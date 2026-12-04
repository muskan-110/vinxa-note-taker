import { useCallback, useEffect, useRef, useState } from 'react';
import { createAudioWebSocket } from '../services/websocketService';

const MAX_QUEUE_SIZE = 32;
const MAX_BUFFERED_AMOUNT = 2 * 1024 * 1024; // 2 MB backpressure limit
const MAX_CHUNK_BYTES = 1024 * 1024; // 1 MB per chunk
const CONNECT_TIMEOUT_MS = 5000;
const STOP_ACK_TIMEOUT_MS = 1000;

const INITIAL_METRICS = {
  chunksSent: 0,
  bytesSent: 0,
  chunksReceived: 0,
  bytesReceived: 0,
  lastChunkAt: null,
};

export function useAudioWebSocket({ meetingId, source, onTranscript, onHighlight }) {
  const [status, setStatus] = useState('not_connected');
  const [metrics, setMetrics] = useState(INITIAL_METRICS);
  const [error, setError] = useState(null);

  const clientRef = useRef(null);
  const queueRef = useRef([]);
  const isProcessingQueueRef = useRef(false);
  const isStreamingRef = useRef(false);
  const isMountedRef = useRef(true);
  const intentionalCloseRef = useRef(false);
  const connectResolverRef = useRef(null);
  const stopResolverRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);
  const onHighlightRef = useRef(onHighlight);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    onHighlightRef.current = onHighlight;
  }, [onHighlight]);

  const clearPendingResolvers = useCallback((connectErr = null) => {
    if (connectResolverRef.current) {
      const { reject, timer } = connectResolverRef.current;
      clearTimeout(timer);
      connectResolverRef.current = null;
      if (connectErr) reject(connectErr);
    }
    if (stopResolverRef.current) {
      const { resolve, timer } = stopResolverRef.current;
      clearTimeout(timer);
      stopResolverRef.current = null;
      resolve();
    }
  }, []);

  const disconnect = useCallback(() => {
    intentionalCloseRef.current = true;
    isStreamingRef.current = false;
    queueRef.current = [];
    isProcessingQueueRef.current = false;
    clearPendingResolvers();

    if (clientRef.current) {
      clientRef.current.close(1000, 'Client disconnected');
      clientRef.current = null;
    }

    if (isMountedRef.current) {
      setStatus((prev) =>
        prev === 'not_connected' ? 'not_connected' : 'disconnected'
      );
    }
  }, [clearPendingResolvers]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      intentionalCloseRef.current = true;
      queueRef.current = [];
      clearPendingResolvers();
      if (clientRef.current) {
        clientRef.current.close(1000, 'Component unmounted');
        clientRef.current = null;
      }
    };
  }, [clearPendingResolvers]);

  const processQueue = useCallback(async () => {
    if (isProcessingQueueRef.current) return;
    isProcessingQueueRef.current = true;

    try {
      while (queueRef.current.length > 0 && clientRef.current) {
        const client = clientRef.current;
        if (client.getReadyState() !== WebSocket.OPEN) {
          break;
        }

        if (client.getBufferedAmount() > MAX_BUFFERED_AMOUNT) {
          await new Promise((r) => setTimeout(r, 50));
          if (!clientRef.current || clientRef.current.getBufferedAmount() > MAX_BUFFERED_AMOUNT * 2) {
            if (isMountedRef.current) {
              setError('Network congestion detected while streaming audio.');
            }
            break;
          }
          continue;
        }

        const item = queueRef.current.shift();
        if (!item) continue;

        const byteSize =
          item instanceof ArrayBuffer ? item.byteLength : item.size || 0;
        if (byteSize === 0) continue;

        if (byteSize > MAX_CHUNK_BYTES) {
          if (isMountedRef.current) {
            setError('Audio chunk exceeded the 1 MB size limit.');
          }
          continue;
        }

        const buffer =
          item instanceof ArrayBuffer ? item : await item.arrayBuffer();
        const sent = client.sendBinary(buffer);
        if (!sent) {
          console.warn(`[Vinxa WS:${source}] Failed to send binary chunk (readyState=${client.getReadyState()})`);
          break;
        }

        if (isMountedRef.current) {
          setMetrics((prev) => {
            const nextCount = prev.chunksSent + 1;
            if (nextCount <= 3 || nextCount % 50 === 0) {
              console.log(
                `[Vinxa WS:${source}] Sent binary chunk #${nextCount} (${buffer.byteLength} bytes)`
              );
            }
            return {
              ...prev,
              chunksSent: nextCount,
              bytesSent: prev.bytesSent + buffer.byteLength,
            };
          });
        }
      }
    } catch {
      if (isMountedRef.current) {
        setError(`Failed to send ${source} audio chunk.`);
      }
    } finally {
      isProcessingQueueRef.current = false;
    }
  }, [source]);

  const connect = useCallback((meetingIdOverride) => {
    const activeMeetingId = meetingIdOverride || meetingId;
    if (!activeMeetingId) {
      return Promise.reject(new Error('Missing meeting ID for WebSocket connection.'));
    }

    if (clientRef.current) {
      const state = clientRef.current.getReadyState();
      if (state === WebSocket.OPEN) {
        return Promise.resolve();
      }
      if (state === WebSocket.CONNECTING && connectResolverRef.current) {
        return connectResolverRef.current.promise;
      }
    }

    intentionalCloseRef.current = false;
    queueRef.current = [];
    setError(null);
    setMetrics(INITIAL_METRICS);
    setStatus('connecting');

    let resolveOuter;
    let rejectOuter;
    const promise = new Promise((resolve, reject) => {
      resolveOuter = resolve;
      rejectOuter = reject;
    });

    const timer = setTimeout(() => {
      if (connectResolverRef.current) {
        connectResolverRef.current = null;
        if (clientRef.current) {
          clientRef.current.close(1000, 'Connection timeout');
          clientRef.current = null;
        }
        const err = new Error(
          `Timed out connecting ${source} stream to backend.`
        );
        if (isMountedRef.current) {
          setStatus('error');
          setError(err.message);
        }
        rejectOuter(err);
      }
    }, CONNECT_TIMEOUT_MS);

    connectResolverRef.current = {
      promise,
      resolve: resolveOuter,
      reject: rejectOuter,
      timer,
    };

    const client = createAudioWebSocket({
      meetingId: activeMeetingId,
      source,
      onMessage: (msg) => {
        if (!isMountedRef.current) return;

        if (msg.type === 'connected') {
          console.log(`[Vinxa WS:${source}] Connected`);
          setStatus('connected');
          if (connectResolverRef.current) {
            const { resolve, timer: t } = connectResolverRef.current;
            clearTimeout(t);
            connectResolverRef.current = null;
            resolve();
          }
        } else if (msg.type === 'stream_started') {
          setStatus('streaming');
        } else if (msg.type === 'transcript') {
          if (onTranscriptRef.current) {
            onTranscriptRef.current(msg);
          }
        } else if (msg.type === 'highlight') {
          if (onHighlightRef.current && msg.highlight) {
            onHighlightRef.current(msg.highlight);
          }
        } else if (msg.type === 'status_update') {
          setMetrics((prev) => ({
            ...prev,
            chunksReceived: msg.total_chunks ?? prev.chunksReceived,
            bytesReceived: msg.total_bytes ?? prev.bytesReceived,
            lastChunkAt: msg.last_chunk_at ?? prev.lastChunkAt,
          }));
        } else if (msg.type === 'stream_stopped') {
          setMetrics((prev) => ({
            ...prev,
            chunksReceived: msg.total_chunks ?? prev.chunksReceived,
            bytesReceived: msg.total_bytes ?? prev.bytesReceived,
          }));
          if (stopResolverRef.current) {
            const { resolve, timer: t } = stopResolverRef.current;
            clearTimeout(t);
            stopResolverRef.current = null;
            resolve();
          }
        } else if (msg.type === 'error') {
          setError(msg.message || 'WebSocket server error.');
        }
      },
      onError: () => {
        if (!isMountedRef.current) return;
        const message = `Unable to connect ${source} WebSocket to backend server.`;
        setError(message);
        setStatus('error');
        clearPendingResolvers(new Error(message));
      },
      onClose: () => {
        clientRef.current = null;
        isStreamingRef.current = false;
        if (!isMountedRef.current) return;

        if (connectResolverRef.current) {
          const message = `${source} WebSocket connection closed before confirmation.`;
          setError(message);
          setStatus('error');
          clearPendingResolvers(new Error(message));
          return;
        }

        if (stopResolverRef.current) {
          clearPendingResolvers();
        }

        if (intentionalCloseRef.current) {
          setStatus('disconnected');
        } else {
          setStatus('error');
          setError(`${source} WebSocket disconnected unexpectedly.`);
        }
      },
    });

    clientRef.current = client;
    return promise;
  }, [meetingId, source, clearPendingResolvers]);

  const startStream = useCallback(
    ({ encoding = 'pcm_s16le', sampleRate = 16000 } = {}) => {
      if (
        !clientRef.current ||
        clientRef.current.getReadyState() !== WebSocket.OPEN
      ) {
        console.warn(`[Vinxa WS:${source}] Cannot send start: WebSocket not OPEN`);
        return false;
      }
      isStreamingRef.current = true;
      setStatus('streaming');
      console.log(`[Vinxa WS:${source}] Sending start (${encoding}, ${sampleRate}Hz)`);
      return clientRef.current.sendJson({
        type: 'start',
        encoding,
        sample_rate: sampleRate,
      });
    },
    [source]
  );

  const sendAudioChunk = useCallback(
    (chunk) => {
      if (!isStreamingRef.current || !clientRef.current) return;
      if (!chunk) return;
      const byteSize =
        chunk instanceof ArrayBuffer ? chunk.byteLength : chunk.size || 0;
      if (byteSize === 0) return;

      if (queueRef.current.length >= MAX_QUEUE_SIZE) {
        if (isMountedRef.current) {
          setError(
            `Streaming queue full for ${source}; audio chunks are being dropped due to slow network.`
          );
        }
        return;
      }

      queueRef.current.push(chunk);
      processQueue();
    },
    [processQueue, source]
  );

  const stopStream = useCallback(async () => {
    isStreamingRef.current = false;

    // Drain queued chunks briefly before sending stop
    if (queueRef.current.length > 0) {
      await processQueue();
    }

    if (clientRef.current && clientRef.current.getReadyState() === WebSocket.OPEN) {
      await new Promise((resolve) => {
        const timer = setTimeout(() => {
          stopResolverRef.current = null;
          resolve();
        }, STOP_ACK_TIMEOUT_MS);

        stopResolverRef.current = { resolve, timer };
        clientRef.current.sendJson({ type: 'stop' });
      });
    }

    disconnect();
  }, [disconnect, processQueue]);

  return {
    status,
    metrics,
    error,
    connect,
    startStream,
    sendAudioChunk,
    stopStream,
    disconnect,
    clearError: () => setError(null),
  };
}

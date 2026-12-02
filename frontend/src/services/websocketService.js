const DEFAULT_WS_URL = 'ws://localhost:8000';

export function getWebSocketBaseUrl() {
  const configured = import.meta.env.VITE_WS_URL || DEFAULT_WS_URL;
  return configured.replace(/\/+$/, '');
}

export function buildAudioWebSocketUrl(meetingId, source) {
  const baseUrl = getWebSocketBaseUrl();
  return `${baseUrl}/ws/meetings/${encodeURIComponent(meetingId)}/${encodeURIComponent(source)}`;
}

export function createAudioWebSocket({
  meetingId,
  source,
  onOpen,
  onMessage,
  onError,
  onClose,
}) {
  const url = buildAudioWebSocketUrl(meetingId, source);
  const ws = new WebSocket(url);
  ws.binaryType = 'arraybuffer';

  ws.onopen = (event) => {
    if (onOpen) onOpen(event);
  };

  ws.onmessage = (event) => {
    if (!onMessage) return;
    if (typeof event.data === 'string') {
      try {
        const parsed = JSON.parse(event.data);
        onMessage(parsed);
      } catch {
        // Ignore malformed JSON frames
      }
    }
  };

  ws.onerror = (event) => {
    if (onError) onError(event);
  };

  ws.onclose = (event) => {
    if (onClose) onClose(event);
  };

  return {
    sendJson(payload) {
      if (ws.readyState !== WebSocket.OPEN) {
        return false;
      }
      ws.send(JSON.stringify(payload));
      return true;
    },
    sendBinary(arrayBuffer) {
      if (ws.readyState !== WebSocket.OPEN) {
        return false;
      }
      ws.send(arrayBuffer);
      return true;
    },
    getBufferedAmount() {
      return ws.bufferedAmount;
    },
    getReadyState() {
      return ws.readyState;
    },
    close(code = 1000, reason = 'Client closed') {
      if (
        ws.readyState === WebSocket.OPEN ||
        ws.readyState === WebSocket.CONNECTING
      ) {
        ws.close(code, reason);
      }
    },
  };
}

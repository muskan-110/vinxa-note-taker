
import { useCallback, useEffect, useRef, useState } from 'react';

export function usePcmStreamer({ label = 'audio', onPcmChunk } = {}) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState(null);

  const audioContextRef = useRef(null);
  const workletLoadedRef = useRef(false);
  const sourceNodeRef = useRef(null);
  const workletNodeRef = useRef(null);
  const gainNodeRef = useRef(null);
  const isPausedRef = useRef(false);
  const isMountedRef = useRef(true);
  const frameCountRef = useRef(0);
  const onPcmChunkRef = useRef(onPcmChunk);

  useEffect(() => {
    onPcmChunkRef.current = onPcmChunk;
  }, [onPcmChunk]);

  const stop = useCallback(async () => {
    isPausedRef.current = false;

    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      try {
        workletNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors
      }
      workletNodeRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }

    if (gainNodeRef.current) {
      try {
        gainNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      gainNodeRef.current = null;
    }

    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      workletLoadedRef.current = false;

      try {
        await ctx.close();
      } catch {
        // Ignore close errors
      }
    }

    if (isMountedRef.current) {
      setIsStreaming(false);
    }

    console.log(`[Vinxa PCM:${label}] Stopped`);
  }, [label]);

  useEffect(() => {
    isMountedRef.current = true;

    return () => {
      isMountedRef.current = false;
      stop();
    };
  }, [stop]);

  // Must be called synchronously inside the user's click handler.
  const prepare = useCallback(() => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;

    if (!AudioCtx) {
      const msg = 'Web Audio API is not supported in this browser.';
      setError(msg);
      console.error(`[Vinxa PCM:${label}] ${msg}`);
      return false;
    }

    try {
      if (
        !audioContextRef.current ||
        audioContextRef.current.state === 'closed'
      ) {
        audioContextRef.current = new AudioCtx();
        workletLoadedRef.current = false;
      }

      const audioContext = audioContextRef.current;

      // audioWorklet is an instance property, not a prototype property.
      if (!audioContext.audioWorklet) {
        const msg =
          'AudioWorklet is not supported. Please use desktop Chrome or Edge.';
        setError(msg);
        console.error(`[Vinxa PCM:${label}] ${msg}`);
        return false;
      }

      if (audioContext.state === 'suspended') {
        audioContext.resume().catch((err) => {
          console.error(
            `[Vinxa PCM:${label}] AudioContext resume failed:`,
            err
          );
        });
      }

      console.log(
        `[Vinxa PCM:${label}] Prepared AudioContext | state=${audioContext.state} | sampleRate=${audioContext.sampleRate}`
      );

      setError(null);
      return true;
    } catch (err) {
      console.error(`[Vinxa PCM:${label}] Prepare failed:`, err);
      setError(`PCM preparation failed: ${err.message}`);
      return false;
    }
  }, [label]);

  const start = useCallback(
    async (mediaStream) => {
      // Disconnect previous nodes while preserving a prepared AudioContext.
      if (workletNodeRef.current) {
        workletNodeRef.current.port.onmessage = null;
        try {
          workletNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        workletNodeRef.current = null;
      }

      if (sourceNodeRef.current) {
        try {
          sourceNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        sourceNodeRef.current = null;
      }

      if (gainNodeRef.current) {
        try {
          gainNodeRef.current.disconnect();
        } catch {
          // Ignore
        }
        gainNodeRef.current = null;
      }

      setError(null);
      isPausedRef.current = false;
      frameCountRef.current = 0;

      if (!mediaStream || mediaStream.getAudioTracks().length === 0) {
        const msg = 'No audio track available for PCM streaming.';
        console.warn(`[Vinxa PCM:${label}] ${msg}`);
        setError(msg);
        return false;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;

      if (!AudioCtx) {
        const msg = 'Web Audio API is not supported in this browser.';
        setError(msg);
        return false;
      }

      try {
        if (
          !audioContextRef.current ||
          audioContextRef.current.state === 'closed'
        ) {
          audioContextRef.current = new AudioCtx();
          workletLoadedRef.current = false;
        }

        const audioContext = audioContextRef.current;

        // Check AudioWorklet on the AudioContext instance.
        if (!audioContext.audioWorklet) {
          const msg =
            'AudioWorklet is not supported. Please use desktop Chrome or Edge.';
          setError(msg);
          return false;
        }

        if (audioContext.state === 'suspended') {
          await audioContext.resume();
        }

        console.log(
          `[Vinxa PCM:${label}] Starting | AudioContext state=${audioContext.state} | tracks=${mediaStream.getAudioTracks().length}`
        );

        if (!workletLoadedRef.current) {
          await audioContext.audioWorklet.addModule('/pcm-processor.js');
          workletLoadedRef.current = true;
          console.log(`[Vinxa PCM:${label}] AudioWorklet module loaded`);
        }

        const audioOnlyStream = new MediaStream(
          mediaStream.getAudioTracks()
        );

        const sourceNode =
          audioContext.createMediaStreamSource(audioOnlyStream);

        const workletNode = new AudioWorkletNode(
          audioContext,
          'pcm-processor'
        );

        const silentGain = audioContext.createGain();
        silentGain.gain.value = 0;

        workletNode.port.onmessage = (event) => {
          if (isPausedRef.current) return;

          if (event.data && onPcmChunkRef.current) {
            frameCountRef.current += 1;

            if (
              frameCountRef.current <= 3 ||
              frameCountRef.current % 50 === 0
            ) {
              console.log(
                `[Vinxa PCM:${label}] Main thread received PCM frame #${frameCountRef.current} (${event.data.byteLength} bytes)`
              );
            }

            onPcmChunkRef.current(event.data);
          }
        };

        sourceNode.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(audioContext.destination);

        sourceNodeRef.current = sourceNode;
        workletNodeRef.current = workletNode;
        gainNodeRef.current = silentGain;

        if (isMountedRef.current) {
          setIsStreaming(true);
        }

        console.log(`[Vinxa PCM:${label}] Pipeline active`);
        return true;
      } catch (err) {
        console.error(`[Vinxa PCM:${label}] Failed to start:`, err);

        await stop();

        if (isMountedRef.current) {
          setError(
            `Unable to initialize 16kHz PCM audio pipeline: ${err.message}`
          );
        }

        return false;
      }
    },
    [label, stop]
  );

  const pause = useCallback(async () => {
    isPausedRef.current = true;

    if (
      audioContextRef.current &&
      audioContextRef.current.state === 'running'
    ) {
      try {
        await audioContextRef.current.suspend();
      } catch {
        // Ignore
      }
    }
  }, []);

  const resume = useCallback(async () => {
    isPausedRef.current = false;

    if (
      audioContextRef.current &&
      audioContextRef.current.state === 'suspended'
    ) {
      try {
        await audioContextRef.current.resume();
      } catch (err) {
        console.error(
          `[Vinxa PCM:${label}] Resume failed:`,
          err
        );
        setError(`Unable to resume PCM streaming: ${err.message}`);
      }
    }
  }, [label]);

  return {
    isStreaming,
    error,
    prepare,
    start,
    pause,
    resume,
    stop,
  };
}

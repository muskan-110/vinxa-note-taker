import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkDisplayAudioSupport,
  getSupportedMimeType,
  mapDisplayMediaError,
} from '../utils/audioHelpers';
import {
  requestDisplayMediaStream,
  stopMediaStream,
} from '../services/audioService';

export function useTabAudio({
  onAudioChunk,
  onStreamStart,
  onStreamStop,
} = {}) {
  const [support] = useState(() => checkDisplayAudioSupport());
  const [tabStream, setTabStream] = useState(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [hasAudio, setHasAudio] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);
  const [error, setError] = useState(() =>
    support.supported ? null : support.reason
  );

  const streamRef = useRef(null);
  const tabRecorderRef = useRef(null);
  const cleanupListenersRef = useRef(null);
  const isMountedRef = useRef(true);
  const isBusyRef = useRef(false);

  const onAudioChunkRef = useRef(onAudioChunk);
  const onStreamStartRef = useRef(onStreamStart);
  const onStreamStopRef = useRef(onStreamStop);

  useEffect(() => {
    onAudioChunkRef.current = onAudioChunk;
  }, [onAudioChunk]);

  useEffect(() => {
    onStreamStartRef.current = onStreamStart;
  }, [onStreamStart]);

  useEffect(() => {
    onStreamStopRef.current = onStreamStop;
  }, [onStreamStop]);

  const teardownCapture = useCallback((endedMessage = null) => {
    if (tabRecorderRef.current) {
      const recorder = tabRecorderRef.current;
      tabRecorderRef.current = null;
      recorder.ondataavailable = null;
      recorder.onerror = null;
      recorder.onstop = null;
      try {
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      } catch {
        // Ignore stop errors during cleanup
      }
    }

    if (onStreamStopRef.current) {
      Promise.resolve(onStreamStopRef.current()).catch(() => {});
    }

    if (cleanupListenersRef.current) {
      cleanupListenersRef.current();
      cleanupListenersRef.current = null;
    }

    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }

    isBusyRef.current = false;

    if (!isMountedRef.current) return;

    setTabStream(null);
    setIsConnecting(false);
    setIsCapturing(false);
    setHasAudio(false);
    setIsAudioMuted(false);
    if (endedMessage) {
      setStatusMessage(endedMessage);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      teardownCapture();
    };
  }, [teardownCapture]);

  const startTabCapture = useCallback(async () => {
    if (isBusyRef.current) return;

    const currentSupport = checkDisplayAudioSupport();
    if (!currentSupport.supported) {
      setError(currentSupport.reason);
      return;
    }

    isBusyRef.current = true;
    setIsConnecting(true);
    setError(null);
    setStatusMessage(null);

    let stream;
    try {
      stream = await requestDisplayMediaStream();
    } catch (err) {
      isBusyRef.current = false;
      if (!isMountedRef.current) return;
      setIsConnecting(false);
      setError(mapDisplayMediaError(err));
      return;
    }

    if (!isMountedRef.current) {
      stopMediaStream(stream);
      return;
    }

    const audioTracks = stream.getAudioTracks();
    const videoTracks = stream.getVideoTracks();

    if (audioTracks.length === 0) {
      stopMediaStream(stream);
      isBusyRef.current = false;
      setIsConnecting(false);
      setIsCapturing(false);
      setHasAudio(false);
      setError(
        "No tab audio detected. Please select a browser tab and enable 'Share tab audio' before sharing."
      );
      return;
    }

    const primaryAudioTrack = audioTracks[0];
    const primaryVideoTrack = videoTracks[0] || null;

    const handleCaptureEnded = () => {
      teardownCapture('Tab sharing has ended.');
    };

    const handleAudioMute = () => {
      if (!isMountedRef.current) return;
      setIsAudioMuted(true);
    };

    const handleAudioUnmute = () => {
      if (!isMountedRef.current) return;
      setIsAudioMuted(false);
    };

    if (primaryVideoTrack) {
      primaryVideoTrack.addEventListener('ended', handleCaptureEnded);
    }
    primaryAudioTrack.addEventListener('ended', handleCaptureEnded);
    primaryAudioTrack.addEventListener('mute', handleAudioMute);
    primaryAudioTrack.addEventListener('unmute', handleAudioUnmute);

    cleanupListenersRef.current = () => {
      if (primaryVideoTrack) {
        primaryVideoTrack.removeEventListener('ended', handleCaptureEnded);
      }
      primaryAudioTrack.removeEventListener('ended', handleCaptureEnded);
      primaryAudioTrack.removeEventListener('mute', handleAudioMute);
      primaryAudioTrack.removeEventListener('unmute', handleAudioUnmute);
    };

    streamRef.current = stream;

    // Create a dedicated audio-only MediaStream for MediaRecorder while keeping tabStream's video track alive
    const audioOnlyStream = new MediaStream(audioTracks);
    const preferredMime = getSupportedMimeType();
    let tabRecorder = null;

    try {
      tabRecorder = preferredMime
        ? new MediaRecorder(audioOnlyStream, { mimeType: preferredMime })
        : new MediaRecorder(audioOnlyStream);
    } catch {
      teardownCapture();
      setError('Unable to initialize tab audio recorder in this browser.');
      return;
    }

    const resolvedMime =
      tabRecorder.mimeType || preferredMime || 'audio/webm';
    tabRecorderRef.current = tabRecorder;

    tabRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0 && onAudioChunkRef.current) {
        try {
          onAudioChunkRef.current(event.data);
        } catch {
          // Keep tab capture resilient
        }
      }
    };

    tabRecorder.onerror = () => {
      if (!isMountedRef.current) return;
      setError('Tab audio recorder encountered an error.');
      teardownCapture();
    };

    if (onStreamStartRef.current) {
      await Promise.resolve(onStreamStartRef.current(stream, resolvedMime)).catch(
        () => {}
      );
    }

    if (!isMountedRef.current || !streamRef.current) {
      return;
    }

    try {
      tabRecorder.start(250);
    } catch {
      teardownCapture();
      setError('Unable to start tab audio streaming.');
      return;
    }

    setTabStream(stream);
    setIsConnecting(false);
    setIsCapturing(true);
    setHasAudio(true);
    setIsAudioMuted(Boolean(primaryAudioTrack.muted));
  }, [teardownCapture]);

  const stopTabCapture = useCallback(() => {
    teardownCapture('Tab sharing stopped.');
  }, [teardownCapture]);

  return {
    tabStream,
    isSupported: support.supported,
    isConnecting,
    isCapturing,
    hasAudio,
    isAudioMuted,
    statusMessage,
    error,
    startTabCapture,
    stopTabCapture,
    clearError: () => setError(null),
  };
}

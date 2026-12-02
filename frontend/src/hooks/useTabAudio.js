import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkDisplayAudioSupport,
  mapDisplayMediaError,
} from '../utils/audioHelpers';
import {
  requestDisplayMediaStream,
  stopMediaStream,
} from '../services/audioService';

export function useTabAudio() {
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
  const cleanupListenersRef = useRef(null);
  const isMountedRef = useRef(true);
  const isBusyRef = useRef(false);

  const teardownCapture = useCallback((endedMessage = null) => {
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

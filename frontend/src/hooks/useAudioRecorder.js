import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkAudioSupport,
  getSupportedMimeType,
} from '../utils/audioHelpers';
import { stopMediaStream } from '../services/audioService';

export function useAudioRecorder({
  acquireStream,
  releaseStream,
  onAudioChunk,
  onRecordingStart,
  onRecordingPause,
  onRecordingResume,
  onRecordingStop,
}) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'recording' | 'paused' | 'completed'
  const [elapsedMs, setElapsedMs] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [mimeType, setMimeType] = useState('audio/webm');
  const [error, setError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const startTimestampRef = useRef(0);
  const accumulatedMsRef = useRef(0);
  const audioUrlRef = useRef(null);
  const statusRef = useRef('idle');
  const isMountedRef = useRef(true);
  const onAudioChunkRef = useRef(onAudioChunk);
  const onRecordingStartRef = useRef(onRecordingStart);
  const onRecordingPauseRef = useRef(onRecordingPause);
  const onRecordingResumeRef = useRef(onRecordingResume);
  const onRecordingStopRef = useRef(onRecordingStop);

  useEffect(() => {
    onAudioChunkRef.current = onAudioChunk;
  }, [onAudioChunk]);

  useEffect(() => {
    onRecordingStartRef.current = onRecordingStart;
  }, [onRecordingStart]);

  useEffect(() => {
    onRecordingPauseRef.current = onRecordingPause;
  }, [onRecordingPause]);

  useEffect(() => {
    onRecordingResumeRef.current = onRecordingResume;
  }, [onRecordingResume]);

  useEffect(() => {
    onRecordingStopRef.current = onRecordingStop;
  }, [onRecordingStop]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    clearTimer();
    startTimestampRef.current = Date.now();
    timerRef.current = setInterval(() => {
      if (!isMountedRef.current) return;
      const total =
        accumulatedMsRef.current + (Date.now() - startTimestampRef.current);
      setElapsedMs(total);
    }, 200);
  }, [clearTimer]);

  const revokeCurrentAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const cleanupStreamsAndRecorder = useCallback(() => {
    clearTimer();
    if (mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // Ignore stop errors during cleanup
      }
      mediaRecorderRef.current = null;
    }
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (releaseStream) {
      releaseStream();
    }
  }, [clearTimer, releaseStream]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (mediaRecorderRef.current) {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onerror = null;
      }
      cleanupStreamsAndRecorder();
      revokeCurrentAudioUrl();
    };
  }, [cleanupStreamsAndRecorder, revokeCurrentAudioUrl]);

  const startRecording = useCallback(async () => {
    if (statusRef.current === 'recording' || statusRef.current === 'paused') {
      return;
    }

    const support = checkAudioSupport();
    if (!support.supported) {
      setError(support.reason);
      return;
    }

    setError(null);
    revokeCurrentAudioUrl();
    setAudioUrl(null);
    setAudioBlob(null);
    chunksRef.current = [];
    accumulatedMsRef.current = 0;
    setElapsedMs(0);

    let stream;
    try {
      stream = await acquireStream();
    } catch (err) {
      if (isMountedRef.current) {
        setError(err?.message || 'Could not access microphone.');
        setStatus('idle');
      }
      return;
    }

    if (!isMountedRef.current) {
      stopMediaStream(stream);
      return;
    }

    streamRef.current = stream;

    const preferredMime = getSupportedMimeType();
    let recorder;
    try {
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
    } catch {
      stopMediaStream(stream);
      streamRef.current = null;
      setError(
        'Failed to initialize audio recording in this browser. Please try again.'
      );
      setStatus('idle');
      return;
    }

    const resolvedMime =
      recorder.mimeType || preferredMime || 'audio/webm';
    setMimeType(resolvedMime);
    mediaRecorderRef.current = recorder;

    const audioTrack = stream.getAudioTracks()[0];
    if (audioTrack) {
      audioTrack.onended = () => {
        if (!isMountedRef.current) return;
        if (
          statusRef.current === 'recording' ||
          statusRef.current === 'paused'
        ) {
          setError(
            'Microphone was disconnected or permission was revoked during recording.'
          );
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state !== 'inactive'
          ) {
            try {
              mediaRecorderRef.current.stop();
            } catch {
              // Ignore
            }
          }
        }
      };
    }

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
        if (statusRef.current === 'recording' && onAudioChunkRef.current) {
          try {
            onAudioChunkRef.current(event.data);
          } catch {
            // Keep local recording resilient
          }
        }
      }
    };

    recorder.onerror = () => {
      if (!isMountedRef.current) return;
      clearTimer();
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      mediaRecorderRef.current = null;
      setError('An audio recording error occurred. Please try again.');
      setStatus('idle');
    };

    recorder.onstop = () => {
      clearTimer();
      stopMediaStream(streamRef.current);
      streamRef.current = null;
      mediaRecorderRef.current = null;

      if (!isMountedRef.current) return;

      const finalBlob = new Blob(chunksRef.current, { type: resolvedMime });
      const objectUrl = URL.createObjectURL(finalBlob);
      revokeCurrentAudioUrl();
      audioUrlRef.current = objectUrl;

      setAudioBlob(finalBlob);
      setAudioUrl(objectUrl);
      setStatus('completed');
      if (onRecordingStopRef.current) {
        onRecordingStopRef.current();
      }
    };

    try {
      recorder.start(250);
      setStatus('recording');
      startTimer();
      if (onRecordingStartRef.current) {
        onRecordingStartRef.current(resolvedMime, stream);
      }
    } catch {
      stopMediaStream(stream);
      streamRef.current = null;
      mediaRecorderRef.current = null;
      setError('Unable to start MediaRecorder. Please check your microphone.');
      setStatus('idle');
    }
  }, [acquireStream, clearTimer, revokeCurrentAudioUrl, startTimer]);

  const pauseRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'recording') return;

    try {
      recorder.pause();
      accumulatedMsRef.current += Date.now() - startTimestampRef.current;
      clearTimer();
      setElapsedMs(accumulatedMsRef.current);
      setStatus('paused');
      if (onRecordingPauseRef.current) {
        onRecordingPauseRef.current();
      }
    } catch {
      setError('Unable to pause recording.');
    }
  }, [clearTimer]);

  const resumeRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state !== 'paused') return;

    try {
      recorder.resume();
      setStatus('recording');
      startTimer();
      if (onRecordingResumeRef.current) {
        onRecordingResumeRef.current();
      }
    } catch {
      setError('Unable to resume recording.');
    }
  }, [startTimer]);

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    if (statusRef.current === 'recording') {
      accumulatedMsRef.current += Date.now() - startTimestampRef.current;
      setElapsedMs(accumulatedMsRef.current);
    }
    clearTimer();

    try {
      recorder.stop();
    } catch {
      cleanupStreamsAndRecorder();
      setStatus('idle');
    }
  }, [cleanupStreamsAndRecorder, clearTimer]);

  const resetRecording = useCallback(() => {
    cleanupStreamsAndRecorder();
    revokeCurrentAudioUrl();
    chunksRef.current = [];
    accumulatedMsRef.current = 0;
    setElapsedMs(0);
    setAudioBlob(null);
    setAudioUrl(null);
    setError(null);
    setStatus('idle');
  }, [cleanupStreamsAndRecorder, revokeCurrentAudioUrl]);

  return {
    status,
    elapsedMs,
    audioBlob,
    audioUrl,
    mimeType,
    error,
    clearError: () => setError(null),
    startRecording,
    pauseRecording,
    resumeRecording,
    stopRecording,
    resetRecording,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  checkAudioSupport,
  mapMediaError,
} from '../utils/audioHelpers';
import {
  enumerateAudioInputs,
  requestMicrophoneStream,
  stopMediaStream,
} from '../services/audioService';

export function useMicrophone() {
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [permissionState, setPermissionState] = useState('prompt');
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [error, setError] = useState(null);

  const activeStreamRef = useRef(null);
  const selectedDeviceIdRef = useRef('');

  useEffect(() => {
    selectedDeviceIdRef.current = selectedDeviceId;
  }, [selectedDeviceId]);

  const refreshDevices = useCallback(async () => {
    try {
      const audioInputs = await enumerateAudioInputs();
      setDevices(audioInputs);

      if (audioInputs.length === 0) {
        setSelectedDeviceId('');
        return audioInputs;
      }

      const currentId = selectedDeviceIdRef.current;
      const stillExists = audioInputs.some((d) => d.deviceId === currentId);

      if (!currentId || !stillExists) {
        setSelectedDeviceId(audioInputs[0].deviceId);
      }

      return audioInputs;
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    const support = checkAudioSupport();
    if (!support.supported) {
      setPermissionState('unsupported');
      setError(support.reason);
      return;
    }

    refreshDevices();

    const handleDeviceChange = () => {
      refreshDevices();
    };

    if (navigator.mediaDevices?.addEventListener) {
      navigator.mediaDevices.addEventListener('devicechange', handleDeviceChange);
    }

    return () => {
      if (navigator.mediaDevices?.removeEventListener) {
        navigator.mediaDevices.removeEventListener(
          'devicechange',
          handleDeviceChange
        );
      }
      stopMediaStream(activeStreamRef.current);
      activeStreamRef.current = null;
    };
  }, [refreshDevices]);

  const releaseStream = useCallback(() => {
    stopMediaStream(activeStreamRef.current);
    activeStreamRef.current = null;
  }, []);

  const acquireStream = useCallback(
    async (deviceIdOverride) => {
      const support = checkAudioSupport();
      if (!support.supported) {
        setPermissionState('unsupported');
        setError(support.reason);
        throw new Error(support.reason);
      }

      setIsRequestingPermission(true);
      setError(null);

      try {
        const targetId =
          deviceIdOverride !== undefined
            ? deviceIdOverride
            : selectedDeviceIdRef.current;

        const stream = await requestMicrophoneStream(targetId || undefined);
        activeStreamRef.current = stream;
        setPermissionState('granted');

        const updatedDevices = await refreshDevices();
        const activeTrack = stream.getAudioTracks()[0];
        const activeDeviceId = activeTrack?.getSettings?.().deviceId;

        if (
          activeDeviceId &&
          updatedDevices.some((d) => d.deviceId === activeDeviceId)
        ) {
          setSelectedDeviceId(activeDeviceId);
        }

        return stream;
      } catch (err) {
        const friendlyMessage = mapMediaError(err);
        setError(friendlyMessage);
        if (
          err?.name === 'NotAllowedError' ||
          err?.name === 'PermissionDeniedError'
        ) {
          setPermissionState('denied');
        }
        throw new Error(friendlyMessage);
      } finally {
        setIsRequestingPermission(false);
      }
    },
    [refreshDevices]
  );

  const setupMicrophone = useCallback(async () => {
    try {
      const stream = await acquireStream();
      stopMediaStream(stream);
      if (activeStreamRef.current === stream) {
        activeStreamRef.current = null;
      }
      return true;
    } catch {
      return false;
    }
  }, [acquireStream]);

  const selectedDevice = devices.find((d) => d.deviceId === selectedDeviceId);
  const selectedDeviceLabel =
    selectedDevice?.label ||
    (devices.length > 0 ? 'Default Microphone' : 'No microphone detected');

  return {
    devices,
    selectedDeviceId,
    setSelectedDeviceId,
    selectedDeviceLabel,
    permissionState,
    isRequestingPermission,
    error,
    clearError: () => setError(null),
    refreshDevices,
    acquireStream,
    releaseStream,
    setupMicrophone,
  };
}

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/ogg;codecs=opus',
  'audio/mp4',
];

export function checkAudioSupport() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      reason: 'Audio recording is only available in a browser environment.',
    };
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      supported: false,
      reason:
        'Your browser does not support microphone access (getUserMedia). Please use desktop Chrome or Microsoft Edge over localhost or HTTPS.',
    };
  }

  if (typeof window.MediaRecorder === 'undefined') {
    return {
      supported: false,
      reason:
        'Your browser does not support MediaRecorder. Please update or switch to desktop Chrome or Microsoft Edge.',
    };
  }

  return { supported: true, reason: null };
}

export function getSupportedMimeType() {
  if (typeof window === 'undefined' || typeof window.MediaRecorder === 'undefined') {
    return '';
  }

  if (typeof window.MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }

  for (const mimeType of PREFERRED_MIME_TYPES) {
    if (window.MediaRecorder.isTypeSupported(mimeType)) {
      return mimeType;
    }
  }

  return '';
}

export function getFileExtensionForMimeType(mimeType = '') {
  const normalized = mimeType.toLowerCase();
  if (normalized.includes('ogg')) return 'ogg';
  if (normalized.includes('mp4')) return 'm4a';
  if (normalized.includes('wav')) return 'wav';
  return 'webm';
}

export function formatDuration(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n) => String(n).padStart(2, '0');

  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function generateRecordingFilename(mimeType = '') {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const ext = getFileExtensionForMimeType(mimeType);
  return `vinxa-recording-${year}-${month}-${day}.${ext}`;
}

export function mapMediaError(error) {
  const name = error?.name || '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
      return 'Microphone permission was denied. Please allow microphone access in your browser settings and try again.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No microphone was found. Please connect a microphone and refresh your device list.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'Your microphone is currently in use by another application or could not be accessed.';
    case 'OverconstrainedError':
      return 'The selected microphone is no longer available. Please choose another device and try again.';
    case 'SecurityError':
      return 'Microphone access requires a secure connection (HTTPS or localhost).';
    default:
      return 'Unable to access the microphone or start recording. Please check your device and try again.';
  }
}

export function checkDisplayAudioSupport() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      reason: 'Browser tab audio capture is only available in a browser environment.',
    };
  }

  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
    return {
      supported: false,
      reason:
        'Your browser does not support tab audio capture (getDisplayMedia). Please use desktop Google Chrome or Microsoft Edge over localhost or HTTPS.',
    };
  }

  return { supported: true, reason: null };
}

export function mapDisplayMediaError(error) {
  const name = error?.name || '';

  switch (name) {
    case 'NotAllowedError':
    case 'PermissionDeniedError':
    case 'AbortError':
      return 'Tab sharing permission was denied or cancelled.';
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return 'No suitable display source is available.';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'The selected tab could not be captured.';
    case 'SecurityError':
      return 'Tab audio capture is unavailable in this browser context.';
    case 'OverconstrainedError':
      return 'The selected display source does not support the requested audio constraints.';
    default:
      return 'Unable to start browser tab audio capture. Please select a browser tab and enable "Share tab audio".';
  }
}

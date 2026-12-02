export async function enumerateAudioInputs() {
  if (!navigator?.mediaDevices?.enumerateDevices) {
    return [];
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((device) => device.kind === 'audioinput');
}

export async function requestMicrophoneStream(deviceId) {
  const audioConstraints = deviceId
    ? { deviceId: { exact: deviceId } }
    : true;

  return navigator.mediaDevices.getUserMedia({
    audio: audioConstraints,
    video: false,
  });
}

export async function requestDisplayMediaStream() {
  return navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: true,
  });
}

export function stopMediaStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors during cleanup
    }
  });
}

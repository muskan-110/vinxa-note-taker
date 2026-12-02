const TARGET_SAMPLE_RATE = 16000;
const FRAME_SAMPLES = 1280; // 80ms at 16kHz (2560 bytes Int16)

class PcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = new Int16Array(FRAME_SAMPLES);
    this._bufferOffset = 0;
    this._phase = 0;
    this._lastSample = 0;
    this._loggedInput = false;
    this._postedCount = 0;
    console.log(`[Vinxa Worklet] Initialized | input sampleRate=${sampleRate}`);
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || input.length === 0 || !input[0] || input[0].length === 0) {
      return true;
    }

    const channelCount = input.length;
    const frameLength = input[0].length;

    if (!this._loggedInput) {
      this._loggedInput = true;
      console.log(
        `[Vinxa Worklet] First input quantum | channels=${channelCount} length=${frameLength}`
      );
    }

    const ratio = sampleRate / TARGET_SAMPLE_RATE;

    // Downmix to mono
    const mono = new Float32Array(frameLength);
    if (channelCount === 1) {
      mono.set(input[0]);
    } else {
      for (let i = 0; i < frameLength; i += 1) {
        let sum = 0;
        for (let ch = 0; ch < channelCount; ch += 1) {
          sum += input[ch][i];
        }
        mono[i] = sum / channelCount;
      }
    }

    while (this._phase < frameLength) {
      const idx = Math.floor(this._phase);
      const frac = this._phase - idx;
      const s0 = idx === 0 ? this._lastSample : mono[idx - 1];
      const s1 = mono[idx];
      const interpolated = s0 + (s1 - s0) * frac;

      const clamped = Math.max(-1, Math.min(1, interpolated));
      const int16 =
        clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);

      this._buffer[this._bufferOffset] = int16;
      this._bufferOffset += 1;

      if (this._bufferOffset >= FRAME_SAMPLES) {
        const out = this._buffer.buffer;
        this._postedCount += 1;
        if (this._postedCount <= 3 || this._postedCount % 50 === 0) {
          console.log(
            `[Vinxa Worklet] Posting PCM frame #${this._postedCount} (${out.byteLength} bytes)`
          );
        }
        this.port.postMessage(out, [out]);
        this._buffer = new Int16Array(FRAME_SAMPLES);
        this._bufferOffset = 0;
      }

      this._phase += ratio;
    }

    this._phase -= frameLength;
    this._lastSample = mono[frameLength - 1];

    return true;
  }
}

registerProcessor('pcm-processor', PcmProcessor);

/**
 * Unified Shared WebAudio Bus for SurvivorHardcore (M5.1).
 * Connects Music, Stingers, and Foley SFX through one AudioContext,
 * one realistic lowpass-damped Stone Catacomb Reverb IR (early reflections + dark tail),
 * one Master DynamicsCompressorNode, and subtle sidechain music ducking on boss roars/ultimates.
 */
class SharedAudioBus {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private musicDuckGain: GainNode | null = null;
  private stingerGain: GainNode | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private pinkNoise: AudioBuffer | null = null;
  private brownNoise: AudioBuffer | null = null;

  ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        const ctx = new AC();
        this.ctx = ctx;

        // Master DynamicsCompressor prevents clipping during dense AoE ultimates
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -13;
        comp.knee.value = 18;
        comp.ratio.value = 5.5;
        comp.attack.value = 0.005;
        comp.release.value = 0.14;
        comp.connect(ctx.destination);
        this.compressor = comp;

        // Music ducking node (allows boss roars & heavy ultimates to breathe cleanly)
        const duck = ctx.createGain();
        duck.gain.value = 1.0;
        duck.connect(comp);
        this.musicDuckGain = duck;

        // Dedicated Stinger bus bypassing music crossfade so Victory/Death stingers never cut off!
        const stinger = ctx.createGain();
        stinger.gain.value = 1.0;
        stinger.connect(comp);
        this.stingerGain = stinger;

        // Realistic dark-stone catacomb Convolution Reverb:
        // Discrete stone-wall early reflections (14–56ms) + lowpass-damped 0.72s diffuse tail
        const convolver = ctx.createConvolver();
        convolver.buffer = this.buildStoneCatacombIR(ctx);

        const reverbTone = ctx.createBiquadFilter();
        reverbTone.type = 'lowpass';
        reverbTone.frequency.value = 2100;
        reverbTone.Q.value = 0.65;

        const send = ctx.createGain();
        send.gain.value = 0.28;
        send.connect(reverbTone);
        reverbTone.connect(convolver);
        convolver.connect(comp);
        this.reverbSend = send;
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private buildStoneCatacombIR(ctx: AudioContext): AudioBuffer {
    const sr = ctx.sampleRate;
    const dur = 0.72;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    const earlyTaps = [
      { ms: 14, l: 0.42, r: 0.18 },
      { ms: 23, l: 0.16, r: 0.36 },
      { ms: 34, l: 0.28, r: 0.22 },
      { ms: 46, l: 0.14, r: 0.24 },
      { ms: 58, l: 0.19, r: 0.12 },
    ];

    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      // 1-pole progressive lowpass filter so stone reverb darkens naturally over time (no tinny hiss!)
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const white = Math.random() * 2 - 1;
        // Cutoff tightens progressively from ~0.35 down to ~0.07 over the tail
        const alpha = Math.max(0.06, 0.34 * (1 - t * 0.8));
        lp = lp + alpha * (white - lp);
        const env = Math.pow(1 - t, 3.1) * (i < sr * 0.015 ? i / (sr * 0.015) : 1);
        data[i] = lp * env * 0.48;
      }
      for (const tap of earlyTaps) {
        const idx = Math.floor((tap.ms / 1000) * sr);
        if (idx < len) {
          data[idx] = (data[idx] ?? 0) + (ch === 0 ? tap.l : tap.r) * 0.42;
        }
      }
    }
    return buf;
  }

  getMaster(): AudioNode | null {
    return this.compressor;
  }

  getMusicBus(): GainNode | null {
    return this.musicDuckGain;
  }

  getStingerBus(): GainNode | null {
    return this.stingerGain;
  }

  getReverbSend(): GainNode | null {
    return this.reverbSend;
  }

  /** Briefly dips music volume (-4 dB) for dramatic Boss Roars, Ultimates, and Level-Ups */
  duckMusic(targetGain = 0.62, holdSec = 0.24): void {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    try {
      this.musicDuckGain.gain.cancelScheduledValues(now);
      this.musicDuckGain.gain.setTargetAtTime(targetGain, now, 0.025);
      this.musicDuckGain.gain.setTargetAtTime(1.0, now + holdSec, 0.18);
    } catch {
      // ignore scheduling edge cases
    }
  }

  getNoiseBuffer(kind: 'white' | 'pink' | 'brown'): AudioBuffer | null {
    const ctx = this.ensureContext();
    if (!ctx) return null;
    if (kind === 'white') {
      if (!this.whiteNoise || this.whiteNoise.sampleRate !== ctx.sampleRate) {
        const len = Math.floor(ctx.sampleRate * 1.5);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.whiteNoise = buf;
      }
      return this.whiteNoise;
    }
    if (kind === 'pink') {
      if (!this.pinkNoise || this.pinkNoise.sampleRate !== ctx.sampleRate) {
        const len = Math.floor(ctx.sampleRate * 2.0);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < len; i++) {
          const w = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + w * 0.0555179;
          b1 = 0.99332 * b1 + w * 0.0750759;
          b2 = 0.96900 * b2 + w * 0.1538520;
          b3 = 0.86650 * b3 + w * 0.3104856;
          b4 = 0.55000 * b4 + w * 0.5329522;
          b5 = -0.7616 * b5 - w * 0.0168980;
          d[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11));
          b6 = w * 0.115926;
        }
        this.pinkNoise = buf;
      }
      return this.pinkNoise;
    }
    if (!this.brownNoise || this.brownNoise.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 2.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = Math.max(-1, Math.min(1, last * 3.4));
      }
      this.brownNoise = buf;
    }
    return this.brownNoise;
  }
}

export const sharedAudioBus = new SharedAudioBus();

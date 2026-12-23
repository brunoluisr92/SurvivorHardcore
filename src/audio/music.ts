import { sharedAudioBus } from './audioBus';

export type MusicTheme =
  | 'silent'
  | 'catacombs'
  | 'necropolis'
  | 'caldera'
  | 'sanctum'
  | 'boss'
  | 'boss_phase2';

interface AcousticThemeSpec {
  stepSec: number;
  /** Sparse 32-step melodic lute/harp notes (0 = breathing rest!) */
  luteNotes: number[];
  /** Slow bowed cello / contrabass drone root changes (0 = hold/rest) */
  droneNotes: number[];
  /** Cast-bronze church / crypt bell tolls (0 = silence) */
  bellNotes: number[];
  /** Optional war frame-drum accent pattern (0=off, 1=rim/ghost, 2=center hit) */
  drumPattern?: number[];
  /** Bowed spiccato tension ostinato for Bosses */
  spiccatoNotes?: number[];
  /** Ambient biome soundscape character (zero flat sine hum!) */
  ambiance: {
    noiseKind: 'pink' | 'brown';
    filterFreq: number;
    lfoHz: number;
    lfoDepth: number;
    gain: number;
    microEvent: 'drip' | 'gust' | 'ember' | 'groan' | 'none';
  };
  /** Slight rubato jitter in seconds for human medieval feel */
  rubatoSec: number;
  reverbMix: number;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Sparse, breathing dark-medieval compositions (35–55% active steps with real space!)
const THEMES: Record<Exclude<MusicTheme, 'silent'>, AcousticThemeSpec> = {
  // Floor -1 Catacombs: Sparse D-Dorian medieval lute call-and-response + bowed low-D cello + dripping stone vault
  catacombs: {
    stepSec: 0.34,
    droneNotes: [
      38, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0,
      36, 0, 0, 0, 0, 0, 0, 0, 38, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      62, 0, 65, 69, 0, 67, 0, 64, 62, 0, 0, 0, 60, 0, 64, 0,
      62, 0, 0, 69, 0, 65, 64, 0, 0, 0, 0, 0, 60, 0, 62, 0,
    ],
    bellNotes: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ],
    ambiance: {
      noiseKind: 'pink',
      filterFreq: 310,
      lfoHz: 0.14,
      lfoDepth: 110,
      gain: 0.045,
      microEvent: 'drip',
    },
    rubatoSec: 0.022,
    reverbMix: 0.42,
  },
  // Floor -2 Cursed Necropolis: Haunting E-Phrygian bowed drone + solitary cast-bronze crypt bell + hollow tomb wind
  necropolis: {
    stepSec: 0.36,
    droneNotes: [
      40, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0,
      38, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      64, 0, 0, 65, 0, 0, 64, 0, 60, 0, 0, 0, 59, 0, 0, 0,
      0, 0, 64, 67, 0, 65, 0, 0, 64, 0, 0, 0, 0, 0, 59, 0,
    ],
    bellNotes: [
      52, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 53, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 0, 0, 0, 0,
    ],
    ambiance: {
      noiseKind: 'pink',
      filterFreq: 440,
      lfoHz: 0.11,
      lfoDepth: 210,
      gain: 0.052,
      microEvent: 'gust',
    },
    rubatoSec: 0.026,
    reverbMix: 0.55,
  },
  // Floor -3 Obsidian Caldera: Tribal frame-drum cadence + muted gut-bass ostinato + volcanic rumble & ember crackle
  caldera: {
    stepSec: 0.27,
    droneNotes: [
      36, 0, 0, 0, 0, 0, 0, 0, 39, 0, 0, 0, 0, 0, 0, 0,
      36, 0, 0, 0, 0, 0, 0, 0, 37, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      55, 0, 60, 0, 63, 0, 0, 60, 0, 0, 58, 0, 55, 0, 0, 0,
      55, 0, 60, 0, 65, 0, 63, 0, 0, 0, 58, 0, 56, 0, 0, 0,
    ],
    bellNotes: [
      0, 0, 0, 0, 0, 0, 0, 0, 48, 0, 0, 0, 0, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 0, 0, 43, 0, 0, 0, 0, 0, 0, 0,
    ],
    drumPattern: [
      2, 0, 1, 0, 2, 1, 0, 1, 2, 0, 1, 0, 2, 0, 1, 1,
      2, 0, 1, 0, 2, 1, 0, 0, 2, 0, 1, 1, 2, 0, 0, 1,
    ],
    ambiance: {
      noiseKind: 'brown',
      filterFreq: 190,
      lfoHz: 0.19,
      lfoDepth: 75,
      gain: 0.075,
      microEvent: 'ember',
    },
    rubatoSec: 0.014,
    reverbMix: 0.36,
  },
  // Floor -4 Abyssal Sanctum: Deep liturgical bowed contrabass fifths + ominous iron bell + subterranean stone groans
  sanctum: {
    stepSec: 0.29,
    droneNotes: [
      34, 0, 0, 0, 0, 0, 0, 0, 40, 0, 0, 0, 0, 0, 0, 0,
      35, 0, 0, 0, 0, 0, 0, 0, 34, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      58, 0, 0, 61, 0, 0, 64, 0, 0, 0, 61, 0, 58, 0, 0, 0,
      0, 0, 61, 0, 65, 0, 64, 0, 58, 0, 0, 0, 57, 0, 0, 0,
    ],
    bellNotes: [
      46, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      52, 0, 0, 0, 0, 0, 0, 0, 46, 0, 0, 0, 0, 0, 0, 0,
    ],
    drumPattern: [
      2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 1, 1, 0, 0, 0,
      2, 0, 0, 0, 1, 0, 1, 0, 2, 0, 0, 0, 1, 0, 0, 1,
    ],
    ambiance: {
      noiseKind: 'brown',
      filterFreq: 230,
      lfoHz: 0.09,
      lfoDepth: 90,
      gain: 0.068,
      microEvent: 'groan',
    },
    rubatoSec: 0.018,
    reverbMix: 0.52,
  },
  // Raid Boss Phase I: Driving war-taiko & frame drums + bowed cello spiccato ostinato + heavy dark horn fifths
  boss: {
    stepSec: 0.195,
    droneNotes: [
      38, 0, 0, 0, 0, 0, 0, 0, 41, 0, 0, 0, 0, 0, 0, 0,
      38, 0, 0, 0, 0, 0, 0, 0, 37, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      0, 0, 62, 0, 65, 0, 0, 64, 0, 0, 62, 0, 69, 0, 68, 0,
      0, 0, 62, 0, 65, 0, 69, 0, 68, 0, 65, 0, 64, 0, 0, 0,
    ],
    spiccatoNotes: [
      50, 0, 50, 53, 50, 0, 57, 56, 50, 0, 50, 53, 55, 0, 53, 52,
      50, 0, 50, 57, 56, 0, 53, 50, 48, 0, 50, 53, 57, 0, 56, 53,
    ],
    bellNotes: [
      50, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      53, 0, 0, 0, 0, 0, 0, 0, 50, 0, 0, 0, 0, 0, 0, 0,
    ],
    drumPattern: [
      2, 0, 1, 1, 2, 0, 1, 0, 2, 1, 0, 1, 2, 0, 1, 1,
      2, 0, 1, 1, 2, 0, 1, 1, 2, 1, 1, 0, 2, 1, 1, 1,
    ],
    ambiance: {
      noiseKind: 'brown',
      filterFreq: 210,
      lfoHz: 0.22,
      lfoDepth: 85,
      gain: 0.05,
      microEvent: 'none',
    },
    rubatoSec: 0.009,
    reverbMix: 0.34,
  },
  // Raid Boss Phase II ENRAGE: Double-time war drums, full bronze bell tolls & fierce bowed spiccato!
  boss_phase2: {
    stepSec: 0.165,
    droneNotes: [
      38, 0, 0, 0, 0, 0, 0, 0, 44, 0, 0, 0, 0, 0, 0, 0,
      41, 0, 0, 0, 0, 0, 0, 0, 38, 0, 0, 0, 0, 0, 0, 0,
    ],
    luteNotes: [
      62, 0, 69, 0, 74, 0, 69, 0, 68, 0, 74, 0, 72, 0, 69, 0,
      65, 0, 72, 0, 77, 0, 74, 0, 69, 0, 68, 0, 65, 0, 64, 0,
    ],
    spiccatoNotes: [
      50, 50, 53, 56, 57, 50, 58, 56, 50, 53, 56, 57, 62, 58, 56, 53,
      50, 50, 57, 58, 62, 57, 56, 53, 48, 50, 53, 56, 57, 62, 58, 56,
    ],
    bellNotes: [
      50, 0, 0, 0, 57, 0, 0, 0, 56, 0, 0, 0, 53, 0, 0, 0,
      62, 0, 0, 0, 58, 0, 0, 0, 57, 0, 0, 0, 50, 0, 0, 0,
    ],
    drumPattern: [
      2, 1, 1, 2, 2, 1, 2, 1, 2, 1, 1, 2, 2, 1, 2, 1,
      2, 1, 2, 1, 2, 1, 1, 2, 2, 1, 2, 1, 2, 2, 1, 2,
    ],
    ambiance: {
      noiseKind: 'brown',
      filterFreq: 260,
      lfoHz: 0.3,
      lfoDepth: 110,
      gain: 0.055,
      microEvent: 'none',
    },
    rubatoSec: 0.007,
    reverbMix: 0.36,
  },
};

/**
 * Physical-Modeled Dark-Medieval Acoustic Soundtrack Engine (M5.1C).
 * Features Karplus-Strong plucked medieval lute, bowed formant cello/hurdy-gurdy drone,
 * inharmonic cast-bronze church bells, medieval war frame-drums, sparse humanized phrasing,
 * living biome micro-ambiance, and choke-proof Victory/Death stingers.
 * Title Screen & Ashgate Temple stay 100% silent via `setTheme('silent')`.
 */
export class DarkMedievalMusicEngine {
  private volumeGain: GainNode | null = null;
  private crossfadeGain: GainNode | null = null;
  private reverbSendGain: GainNode | null = null;
  private stingerGain: GainNode | null = null;

  private ambientGain: GainNode | null = null;
  private ambientNoise: AudioBufferSourceNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientLfo: OscillatorNode | null = null;
  private ambientLfoGain: GainNode | null = null;

  private luteBufferCache = new Map<number, AudioBuffer>();
  private theme: MusicTheme = 'silent';
  private schedulerId: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  muted = false;
  volume = 0.38;

  private ensureGraph(): AudioContext | null {
    const ctx = sharedAudioBus.ensureContext();
    if (!ctx) return null;
    if (!this.volumeGain) {
      const musicBus = sharedAudioBus.getMusicBus() ?? ctx.destination;
      const stingerBus = sharedAudioBus.getStingerBus() ?? ctx.destination;

      const vol = ctx.createGain();
      vol.gain.value = this.muted ? 0 : this.volume * 0.34;
      vol.connect(musicBus);
      this.volumeGain = vol;

      const xf = ctx.createGain();
      xf.gain.value = 1;
      xf.connect(vol);
      this.crossfadeGain = xf;

      const revSend = ctx.createGain();
      revSend.gain.value = 0.4;
      const sharedRev = sharedAudioBus.getReverbSend();
      if (sharedRev) {
        xf.connect(revSend);
        revSend.connect(sharedRev);
      }
      this.reverbSendGain = revSend;

      const st = ctx.createGain();
      st.gain.value = this.muted ? 0 : Math.max(0.18, this.volume * 0.42);
      st.connect(stingerBus);
      if (sharedRev) st.connect(sharedRev);
      this.stingerGain = st;
    }
    return ctx;
  }

  unlock(): void {
    const ctx = this.ensureGraph();
    if (ctx && this.theme !== 'silent' && this.schedulerId === null) {
      this.startLoop();
    }
  }

  updateSettings(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    const ctx = sharedAudioBus.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.volumeGain) {
      this.volumeGain.gain.setTargetAtTime(this.muted ? 0 : this.volume * 0.34, now, 0.08);
    }
    if (this.stingerGain) {
      this.stingerGain.gain.setTargetAtTime(this.muted ? 0 : Math.max(0.18, this.volume * 0.42), now, 0.06);
    }
  }

  setTheme(next: MusicTheme): void {
    if (this.theme === next) return;
    this.theme = next;
    this.stepIndex = 0;
    this.stopLoop();
    this.stopAmbientBed();

    const ctx = sharedAudioBus.ensureContext();
    if (next === 'silent') {
      if (this.crossfadeGain && ctx) {
        this.crossfadeGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.12);
      }
      return;
    }
    this.startLoop();
  }

  private stopLoop(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  /** Smooth fade-out before stopping ambient bed nodes (zero DC clicks/pops!) */
  private stopAmbientBed(): void {
    const ctx = sharedAudioBus.ensureContext();
    const ambGain = this.ambientGain;
    const ambNoise = this.ambientNoise;
    const ambFilter = this.ambientFilter;
    const ambLfo = this.ambientLfo;
    const ambLfoGain = this.ambientLfoGain;

    this.ambientGain = null;
    this.ambientNoise = null;
    this.ambientFilter = null;
    this.ambientLfo = null;
    this.ambientLfoGain = null;

    if (!ctx || !ambGain) return;
    const now = ctx.currentTime;
    try {
      ambGain.gain.cancelScheduledValues(now);
      ambGain.gain.setTargetAtTime(0.0001, now, 0.045);
      ambNoise?.stop(now + 0.16);
      ambLfo?.stop(now + 0.16);
      window.setTimeout(() => {
        try {
          ambNoise?.disconnect();
          ambFilter?.disconnect();
          ambLfo?.disconnect();
          ambLfoGain?.disconnect();
          ambGain.disconnect();
        } catch {
          // ignore cleanup errors
        }
      }, 220);
    } catch {
      // ignore
    }
  }

  private startAmbientBed(spec: AcousticThemeSpec): void {
    this.stopAmbientBed();
    const ctx = this.ensureGraph();
    if (!ctx || !this.crossfadeGain) return;
    const buf = sharedAudioBus.getNoiseBuffer(spec.ambiance.noiseKind);
    if (!buf) return;

    const now = ctx.currentTime;
    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, now);
    ambGain.gain.linearRampToValueAtTime(spec.ambiance.gain, now + 0.85);
    ambGain.connect(this.crossfadeGain);

    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(spec.ambiance.filterFreq, now);
    filter.Q.setValueAtTime(spec.ambiance.noiseKind === 'brown' ? 0.9 : 1.5, now);

    // Slow LFO sweeps air/wind resonance so the dungeon feels breathing, not static
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(spec.ambiance.lfoHz, now);
    lfoGain.gain.setValueAtTime(spec.ambiance.lfoDepth, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    src.connect(filter);
    filter.connect(ambGain);
    src.start(now, Math.random() * 0.8);
    lfo.start(now);

    this.ambientGain = ambGain;
    this.ambientNoise = src;
    this.ambientFilter = filter;
    this.ambientLfo = lfo;
    this.ambientLfoGain = lfoGain;
  }

  private startLoop(): void {
    this.stopLoop();
    if (this.theme === 'silent') return;
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const spec = THEMES[this.theme];
    const now = ctx.currentTime;
    if (this.crossfadeGain) {
      this.crossfadeGain.gain.cancelScheduledValues(now);
      this.crossfadeGain.gain.setValueAtTime(0.02, now);
      this.crossfadeGain.gain.linearRampToValueAtTime(1.0, now + 0.55);
    }
    if (this.reverbSendGain) {
      this.reverbSendGain.gain.setTargetAtTime(spec.reverbMix, now, 0.25);
    }

    this.startAmbientBed(spec);
    this.nextNoteTime = now + 0.08;

    this.schedulerId = window.setInterval(() => {
      const liveCtx = sharedAudioBus.ensureContext();
      if (!liveCtx || liveCtx.state !== 'running') return;
      if (this.muted || this.volume <= 0.01) {
        this.nextNoteTime = liveCtx.currentTime + 0.06;
        return;
      }
      const lookahead = liveCtx.currentTime + 0.16;
      if (this.nextNoteTime < liveCtx.currentTime - 0.3) {
        this.nextNoteTime = liveCtx.currentTime + 0.04;
      }
      while (this.nextNoteTime < lookahead) {
        this.scheduleStep(liveCtx, spec, this.stepIndex, this.nextNoteTime);
        this.nextNoteTime += spec.stepSec;
        this.stepIndex = (this.stepIndex + 1) % 32;
      }
    }, 35);
  }

  /**
   * Karplus-Strong physical-modeled medieval gut-string lute/oud buffer (cached per MIDI note).
   * Warm wooden body resonance + natural string-damping decay — zero synth buzz!
   */
  private getLuteBuffer(ctx: AudioContext, midi: number): AudioBuffer {
    const cached = this.luteBufferCache.get(midi);
    if (cached && cached.sampleRate === ctx.sampleRate) return cached;

    const sr = ctx.sampleRate;
    const freq = midiToHz(midi);
    const period = Math.max(2, Math.round(sr / freq));
    const durSec = Math.min(2.4, Math.max(1.1, 140 / freq));
    const len = Math.floor(sr * durSec);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    // Seed delay line with warm low-passed pluck burst + pick-position comb notch
    const ring = new Float32Array(period);
    let smooth = 0;
    for (let i = 0; i < period; i++) {
      const raw = Math.random() * 2 - 1;
      smooth = smooth * 0.52 + raw * 0.48;
      ring[i] = smooth;
    }
    const pickDelay = Math.max(1, Math.floor(period * 0.24));
    for (let i = period - 1; i >= pickDelay; i--) {
      ring[i] = (ring[i]! - ring[i - pickDelay]! * 0.45) * 0.85;
    }

    const decay = 0.9948 - Math.min(0.003, (freq / 1200) * 0.0025);
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const nextIdx = (idx + 1) % period;
      const sample = ring[idx]!;
      // Classic Karplus-Strong 2-point string-damping lowpass
      ring[idx] = (sample + ring[nextIdx]!) * 0.5 * decay;
      out[i] = sample * 0.72;
      idx = nextIdx;
    }

    if (this.luteBufferCache.size > 48) {
      const firstKey = this.luteBufferCache.keys().next().value;
      if (firstKey !== undefined) this.luteBufferCache.delete(firstKey);
    }
    this.luteBufferCache.set(midi, buf);
    return buf;
  }

  private scheduleLutePluck(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    when: number,
    velocity: number,
    pan = 0,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getLuteBuffer(ctx, midi);

    // Wooden lute body resonance filter (warm 210 Hz body + gentle high rolloff)
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.setValueAtTime(215, when);
    body.Q.setValueAtTime(1.4, when);
    body.gain.setValueAtTime(4.5, when);

    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.setValueAtTime(2600 + velocity * 1400, when);
    damp.frequency.exponentialRampToValueAtTime(850, when + 0.9);

    const g = ctx.createGain();
    g.gain.setValueAtTime(velocity * 0.34, when);
    g.gain.exponentialRampToValueAtTime(0.0008, when + 1.45);

    src.connect(body);
    body.connect(damp);
    damp.connect(g);
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p);
      p.connect(dest);
    } else {
      g.connect(dest);
    }
    src.start(when);
  }

  /** Bowed medieval cello / hurdy-gurdy drone with wooden body formant filtering & slow vibrato */
  private scheduleBowedDrone(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    when: number,
    dur: number,
    peakGain: number,
  ): void {
    const freq = midiToHz(midi);
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.9965, when);
    osc2.frequency.setValueAtTime(freq * 1.0035, when);

    // Subtle delayed bow vibrato (4.6 Hz)
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    vib.frequency.setValueAtTime(4.6, when);
    vibGain.gain.setValueAtTime(0.0001, when);
    vibGain.gain.linearRampToValueAtTime(freq * 0.007, when + Math.min(0.65, dur * 0.3));
    vib.connect(vibGain);
    vibGain.connect(osc1.frequency);
    vibGain.connect(osc2.frequency);

    // Cello wood-body lowpass + warm body formant peak
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, when);
    lp.frequency.linearRampToValueAtTime(760, when + dur * 0.35);
    lp.frequency.linearRampToValueAtTime(380, when + dur);
    lp.Q.setValueAtTime(1.1, when);

    const formant = ctx.createBiquadFilter();
    formant.type = 'peaking';
    formant.frequency.setValueAtTime(275, when);
    formant.Q.setValueAtTime(1.8, when);
    formant.gain.setValueAtTime(5.0, when);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, when);
    env.gain.linearRampToValueAtTime(peakGain, when + Math.min(0.42, dur * 0.28));
    env.gain.setValueAtTime(peakGain * 0.92, when + dur * 0.72);
    env.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(formant);
    formant.connect(env);
    env.connect(dest);

    osc1.start(when);
    osc2.start(when);
    vib.start(when);
    osc1.stop(when + dur + 0.05);
    osc2.stop(when + dur + 0.05);
    vib.stop(when + dur + 0.05);
  }

  /** Short aggressive bowed cello spiccato for Raid Boss tension */
  private scheduleSpiccato(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    when: number,
    velocity: number,
  ): void {
    const freq = midiToHz(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, when);

    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1450, when);
    filt.frequency.exponentialRampToValueAtTime(340, when + 0.14);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(velocity * 0.18, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.15);

    osc.connect(filt);
    filt.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.17);
  }

  /** Inharmonic cast-bronze church/crypt bell (modal ratios 0.5, 1.0, 1.2, 1.5, 2.0 + mallet transient) */
  private scheduleBronzeBell(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    when: number,
    gainScale: number,
  ): void {
    const base = midiToHz(midi);
    const partials: Array<[number, number, number]> = [
      [0.5, 1.0, 2.4], // Hum
      [1.0, 0.85, 1.75], // Prime
      [1.189, 0.55, 1.25], // Minor-third tierce (classic cathedral melancholy!)
      [1.5, 0.35, 0.95], // Quint
      [2.0, 0.25, 0.65], // Nominal
    ];
    for (const [ratio, amp, dur] of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * ratio, when);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(gainScale * amp * 0.16, when + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + dur + 0.03);
    }
  }

  /** Layered medieval frame drum / war taiko (membrane pitch drop + damped skin slap) */
  private scheduleFrameDrum(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    accent: number,
  ): void {
    const isHeavy = accent >= 2;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isHeavy ? 96 : 138, when);
    osc.frequency.exponentialRampToValueAtTime(isHeavy ? 41 : 68, when + 0.15);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(isHeavy ? 0.36 : 0.16, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, when + (isHeavy ? 0.24 : 0.12));

    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.26);

    // Damped calfskin slap transient
    const noiseBuf = sharedAudioBus.getNoiseBuffer('pink');
    if (noiseBuf) {
      const n = ctx.createBufferSource();
      n.buffer = noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(isHeavy ? 520 : 940, when);
      f.Q.setValueAtTime(1.6, when);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(isHeavy ? 0.16 : 0.09, when);
      ng.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
      n.connect(f);
      f.connect(ng);
      ng.connect(dest);
      n.start(when, Math.random() * 0.5, 0.06);
    }
  }

  /** Living diegetic biome micro-events during rests (water drips, ember crackles, stone groans) */
  private scheduleBiomeMicroEvent(
    ctx: AudioContext,
    dest: AudioNode,
    kind: AcousticThemeSpec['ambiance']['microEvent'],
    when: number,
  ): void {
    if (kind === 'none') return;
    if (kind === 'drip' && Math.random() < 0.12) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const f0 = 640 + Math.random() * 340;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, when);
      osc.frequency.exponentialRampToValueAtTime(f0 * 2.15, when + 0.055);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(0.055, when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 0.08);
      osc.connect(g);
      g.connect(dest);
      osc.start(when);
      osc.stop(when + 0.09);
    } else if (kind === 'ember' && Math.random() < 0.2) {
      const buf = sharedAudioBus.getNoiseBuffer('white');
      if (!buf) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(2600 + Math.random() * 2400, when);
      f.Q.setValueAtTime(3.0, when);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.07, when);
      g.gain.exponentialRampToValueAtTime(0.0008, when + 0.025);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(when, Math.random() * 0.5, 0.03);
    } else if (kind === 'groan' && Math.random() < 0.07) {
      this.scheduleBowedDrone(ctx, dest, 31 + Math.floor(Math.random() * 4), when, 2.2, 0.07);
    }
  }

  private scheduleStep(ctx: AudioContext, spec: AcousticThemeSpec, idx: number, baseWhen: number): void {
    const dest = this.crossfadeGain;
    if (!dest) return;
    const rubato = (Math.random() - 0.5) * spec.rubatoSec;
    const when = Math.max(ctx.currentTime + 0.005, baseWhen + rubato);
    const beatAccent = idx % 8 === 0 ? 1.0 : idx % 4 === 0 ? 0.84 : 0.68;
    const velJitter = 0.85 + Math.random() * 0.3;

    const drone = spec.droneNotes[idx % spec.droneNotes.length] ?? 0;
    if (drone > 0) {
      this.scheduleBowedDrone(ctx, dest, drone, when, spec.stepSec * 7.8, 0.2);
      // Add subtle liturgical fifth in Abyssal Sanctum & Bosses
      if (this.theme === 'sanctum' || this.theme === 'boss' || this.theme === 'boss_phase2') {
        this.scheduleBowedDrone(ctx, dest, drone + 7, when + 0.04, spec.stepSec * 7.2, 0.1);
      }
    }

    const lute = spec.luteNotes[idx % spec.luteNotes.length] ?? 0;
    if (lute > 0) {
      // Gentle occasional octave/rest variation so long runs never sound robotic
      const skipGhost = idx % 4 !== 0 && Math.random() < 0.1;
      if (!skipGhost) {
        const pan = (idx % 2 === 0 ? -0.18 : 0.18) + (Math.random() - 0.5) * 0.1;
        this.scheduleLutePluck(ctx, dest, lute, when, beatAccent * velJitter, pan);
      }
    }

    const spic = spec.spiccatoNotes?.[idx % spec.spiccatoNotes.length] ?? 0;
    if (spic > 0) {
      this.scheduleSpiccato(ctx, dest, spic, when, beatAccent * velJitter);
    }

    const bell = spec.bellNotes[idx % spec.bellNotes.length] ?? 0;
    if (bell > 0) {
      this.scheduleBronzeBell(ctx, dest, bell, when, 0.85 * velJitter);
    }

    const drum = spec.drumPattern?.[idx % spec.drumPattern.length] ?? 0;
    if (drum > 0) {
      this.scheduleFrameDrum(ctx, dest, when, drum);
    }

    this.scheduleBiomeMicroEvent(ctx, dest, spec.ambiance.microEvent, when + spec.stepSec * 0.4);
  }

  /** Choke-proof Extraction Victory Fanfare: warm medieval lute roll + cathedral bronze bell cadence */
  playVictoryFanfare(): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.stingerGain || this.muted || this.volume <= 0.01) return;
    const now = ctx.currentTime + 0.03;
    const chord = [50, 57, 62, 66, 69, 74];
    chord.forEach((m, i) => {
      this.scheduleLutePluck(ctx, this.stingerGain!, m, now + i * 0.085, 0.95, (i - 2.5) * 0.12);
    });
    this.scheduleBronzeBell(ctx, this.stingerGain, 62, now + 0.42, 1.1);
  }

  /** Choke-proof Hardcore Death Requiem: solemn low funeral church bell toll + decaying cello fifth */
  playDeathRequiem(): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.stingerGain || this.muted || this.volume <= 0.01) return;
    const now = ctx.currentTime + 0.03;
    this.scheduleBronzeBell(ctx, this.stingerGain, 45, now, 1.25);
    this.scheduleBronzeBell(ctx, this.stingerGain, 43, now + 0.62, 0.9);
    this.scheduleBowedDrone(ctx, this.stingerGain, 38, now + 0.08, 2.3, 0.24);
    this.scheduleBowedDrone(ctx, this.stingerGain, 45, now + 0.18, 2.1, 0.14);
  }

  destroy(): void {
    this.stopLoop();
    this.stopAmbientBed();
  }
}

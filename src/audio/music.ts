export type MusicTheme =
  | 'silent'
  | 'sanctuary'
  | 'catacombs'
  | 'necropolis'
  | 'caldera'
  | 'sanctum'
  | 'boss'
  | 'boss_phase2';

interface ThemePattern {
  stepSec: number;
  /** 32-step A/B phrase for genuine dark-medieval harmonic movement */
  bassNotes: number[];
  arpNotes: number[];
  bellNotes?: number[];
  drums?: boolean;
  doubleDrums?: boolean;
  cutoffHz: number;
  ambientBed?: {
    freqHz: number;
    gain: number;
    noiseCutoffHz: number;
    noiseGain: number;
  };
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const PATTERNS: Record<Exclude<MusicTheme, 'silent'>, ThemePattern> = {
  // Kept strictly silent on Title/Temple via setTheme('silent'); only used if explicitly requested
  sanctuary: {
    stepSec: 0.42,
    bassNotes: [
      50, 50, 50, 50, 48, 48, 48, 48, 45, 45, 45, 45, 48, 48, 50, 50,
      50, 50, 53, 53, 52, 52, 48, 48, 45, 45, 47, 47, 48, 48, 50, 50,
    ],
    arpNotes: [
      62, 69, 74, 69, 60, 67, 72, 67, 57, 64, 69, 64, 60, 67, 69, 74,
      62, 69, 77, 74, 60, 67, 76, 72, 57, 64, 71, 69, 60, 67, 72, 74,
    ],
    bellNotes: [
      74, 0, 0, 0, 72, 0, 0, 0, 69, 0, 0, 0, 72, 0, 74, 0,
      77, 0, 0, 0, 76, 0, 0, 0, 71, 0, 0, 0, 72, 0, 74, 0,
    ],
    cutoffHz: 1450,
  },
  // Floor -1 Catacombs: Brooding D-minor 32-step A/B dungeon pulse + subterranean drip air bed
  catacombs: {
    stepSec: 0.295,
    bassNotes: [
      38, 0, 38, 41, 45, 0, 43, 41, 38, 0, 36, 38, 41, 0, 40, 38,
      38, 0, 41, 45, 46, 0, 45, 43, 41, 0, 40, 38, 36, 0, 38, 0,
    ],
    arpNotes: [
      57, 62, 65, 62, 57, 64, 65, 64, 55, 60, 64, 60, 57, 61, 64, 61,
      57, 62, 65, 69, 58, 65, 69, 65, 57, 64, 67, 64, 55, 61, 64, 62,
    ],
    bellNotes: [
      0, 0, 0, 0, 69, 0, 0, 0, 0, 0, 0, 0, 64, 0, 0, 0,
      74, 0, 0, 0, 70, 0, 0, 0, 69, 0, 0, 0, 64, 0, 62, 0,
    ],
    cutoffHz: 1180,
    ambientBed: { freqHz: 73.4, gain: 0.035, noiseCutoffHz: 340, noiseGain: 0.025 },
  },
  // Floor -2 Necropolis: Haunted E-Phrygian 32-step crypt chimes + hollow tomb wind
  necropolis: {
    stepSec: 0.285,
    bassNotes: [
      40, 0, 41, 40, 38, 0, 40, 38, 36, 0, 38, 40, 41, 0, 40, 36,
      40, 0, 43, 41, 40, 0, 38, 36, 35, 0, 36, 38, 41, 0, 40, 0,
    ],
    arpNotes: [
      64, 65, 69, 65, 62, 64, 67, 64, 60, 64, 67, 64, 65, 64, 60, 59,
      64, 67, 71, 67, 64, 65, 69, 65, 59, 62, 65, 62, 60, 64, 65, 64,
    ],
    bellNotes: [
      76, 0, 0, 77, 0, 0, 72, 0, 76, 0, 0, 71, 0, 0, 72, 0,
      79, 0, 0, 77, 0, 0, 76, 0, 71, 0, 0, 72, 0, 0, 76, 0,
    ],
    cutoffHz: 1320,
    ambientBed: { freqHz: 82.4, gain: 0.032, noiseCutoffHz: 520, noiseGain: 0.032 },
  },
  // Floor -3 Obsidian Caldera: Driving C-minor volcanic drums + deep magma rumble
  caldera: {
    stepSec: 0.255,
    bassNotes: [
      36, 36, 39, 36, 43, 36, 41, 39, 36, 36, 39, 41, 43, 41, 39, 38,
      36, 36, 43, 41, 44, 43, 41, 39, 36, 39, 41, 43, 46, 43, 41, 38,
    ],
    arpNotes: [
      55, 60, 63, 60, 58, 63, 65, 63, 55, 60, 62, 60, 58, 62, 63, 62,
      55, 60, 63, 67, 56, 63, 67, 63, 58, 62, 65, 62, 58, 62, 67, 65,
    ],
    drums: true,
    cutoffHz: 1120,
    ambientBed: { freqHz: 55.0, gain: 0.05, noiseCutoffHz: 210, noiseGain: 0.045 },
  },
  // Floor -4 Abyssal Sanctum: Ominous Bb-minor dark iron march & abyssal sub-drone
  sanctum: {
    stepSec: 0.238,
    bassNotes: [
      34, 34, 37, 34, 41, 34, 40, 37, 34, 34, 37, 40, 41, 40, 37, 35,
      34, 34, 41, 40, 42, 41, 37, 35, 34, 37, 40, 41, 46, 41, 40, 37,
    ],
    arpNotes: [
      58, 61, 65, 61, 56, 61, 64, 61, 58, 61, 65, 68, 65, 64, 61, 58,
      58, 61, 65, 70, 61, 64, 68, 64, 58, 61, 65, 68, 70, 68, 65, 61,
    ],
    bellNotes: [
      70, 0, 0, 0, 73, 0, 0, 0, 77, 0, 0, 0, 76, 0, 73, 0,
      70, 0, 0, 73, 77, 0, 0, 76, 82, 0, 0, 77, 76, 0, 73, 0,
    ],
    drums: true,
    cutoffHz: 1280,
    ambientBed: { freqHz: 46.2, gain: 0.055, noiseCutoffHz: 260, noiseGain: 0.036 },
  },
  // Raid Boss Phase I: High-tension war-drums & 32-step gothic ostinato
  boss: {
    stepSec: 0.185,
    bassNotes: [
      38, 38, 41, 38, 45, 38, 44, 41, 38, 38, 41, 43, 45, 44, 41, 40,
      38, 38, 45, 44, 46, 45, 41, 38, 36, 38, 41, 43, 45, 46, 44, 41,
    ],
    arpNotes: [
      62, 65, 69, 65, 62, 68, 69, 68, 60, 65, 67, 65, 62, 67, 69, 70,
      62, 65, 69, 74, 65, 68, 70, 68, 62, 65, 69, 72, 74, 70, 69, 65,
    ],
    drums: true,
    cutoffHz: 1750,
    ambientBed: { freqHz: 58.3, gain: 0.04, noiseCutoffHz: 240, noiseGain: 0.025 },
  },
  // Raid Boss Phase II ENRAGE: Double-time war-drums, bright resonant brass & frantic 32-step climax!
  boss_phase2: {
    stepSec: 0.158,
    bassNotes: [
      38, 38, 41, 44, 45, 38, 46, 44, 38, 41, 44, 45, 50, 46, 44, 41,
      38, 38, 45, 46, 50, 45, 44, 41, 36, 38, 41, 44, 45, 50, 46, 44,
    ],
    arpNotes: [
      62, 69, 74, 69, 62, 68, 74, 68, 65, 69, 72, 69, 62, 70, 74, 76,
      62, 69, 77, 74, 65, 70, 76, 70, 62, 69, 74, 77, 81, 77, 74, 70,
    ],
    bellNotes: [
      74, 0, 77, 0, 81, 0, 77, 0, 76, 0, 74, 0, 70, 0, 74, 0,
      81, 0, 82, 0, 86, 0, 81, 0, 77, 0, 76, 0, 74, 0, 70, 0,
    ],
    drums: true,
    doubleDrums: true,
    cutoffHz: 2150,
    ambientBed: { freqHz: 61.7, gain: 0.052, noiseCutoffHz: 320, noiseGain: 0.032 },
  },
};

/**
 * Zero-copyright procedural Dark-Medieval WebAudio Soundtrack Engine (M5.0B).
 * Uses a jitter-free lookahead scheduler (`ctx.currentTime`), smooth gain crossfades,
 * 32-step A/B harmonic motifs, Boss Phase II escalation, and subtle in-run biome ambient beds.
 * Title Screen & Ashgate Temple stay 100% silent via `setTheme('silent')`.
 */
export class DarkMedievalMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crossfadeGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private ambientNoise: AudioBufferSourceNode | null = null;
  private ambientNoiseFilter: BiquadFilterNode | null = null;
  private theme: MusicTheme = 'silent';
  private schedulerId: number | null = null;
  private stepIndex = 0;
  private nextNoteTime = 0;

  muted = false;
  volume = 0.38;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        this.filterNode = this.ctx.createBiquadFilter();
        this.filterNode.type = 'lowpass';
        this.filterNode.frequency.value = 1350;

        this.crossfadeGain = this.ctx.createGain();
        this.crossfadeGain.gain.value = 1;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.24;

        this.filterNode.connect(this.crossfadeGain);
        this.crossfadeGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.theme !== 'silent' && this.schedulerId === null) {
      this.startLoop();
    }
  }

  updateSettings(muted: boolean, volume: number): void {
    this.muted = muted;
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume * 0.24,
        this.ctx.currentTime,
        0.08,
      );
    }
  }

  setTheme(next: MusicTheme): void {
    if (this.theme === next) return;
    this.theme = next;
    this.stepIndex = 0;
    this.stopLoop();
    this.stopAmbientBed();

    if (next === 'silent') {
      if (this.crossfadeGain && this.ctx) {
        this.crossfadeGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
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

  private stopAmbientBed(): void {
    if (this.ambientGain && this.ctx) {
      try {
        this.ambientGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
      } catch {
        // ignore
      }
    }
    if (this.ambientOsc) {
      try {
        this.ambientOsc.stop();
        this.ambientOsc.disconnect();
      } catch {
        // ignore
      }
      this.ambientOsc = null;
    }
    if (this.ambientNoise) {
      try {
        this.ambientNoise.stop();
        this.ambientNoise.disconnect();
      } catch {
        // ignore
      }
      this.ambientNoise = null;
    }
    if (this.ambientNoiseFilter) {
      this.ambientNoiseFilter.disconnect();
      this.ambientNoiseFilter = null;
    }
    if (this.ambientGain) {
      this.ambientGain.disconnect();
      this.ambientGain = null;
    }
  }

  private startAmbientBed(pattern: ThemePattern): void {
    this.stopAmbientBed();
    if (!pattern.ambientBed || !this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const bed = pattern.ambientBed;

    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, now);
    ambGain.gain.linearRampToValueAtTime(1.0, now + 0.5);
    ambGain.connect(this.masterGain);
    this.ambientGain = ambGain;

    // Subtle deep resonant stone/magma sub-drone
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(bed.freqHz, now);
    oscGain.gain.setValueAtTime(bed.gain, now);
    osc.connect(oscGain);
    oscGain.connect(ambGain);
    osc.start(now);
    this.ambientOsc = osc;

    // Subtle filtered dungeon air / crypt wind loop
    const bufLen = Math.floor(ctx.sampleRate * 2.0);
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;

    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.setValueAtTime(bed.noiseCutoffHz, now);
    nf.Q.setValueAtTime(1.1, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(bed.noiseGain, now);
    noise.connect(nf);
    nf.connect(nGain);
    nGain.connect(ambGain);
    noise.start(now);
    this.ambientNoise = noise;
    this.ambientNoiseFilter = nf;
  }

  private startLoop(): void {
    this.stopLoop();
    if (this.theme === 'silent') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const pattern = PATTERNS[this.theme];
    const now = ctx.currentTime;
    if (this.filterNode) {
      this.filterNode.frequency.setTargetAtTime(pattern.cutoffHz, now, 0.22);
    }
    if (this.crossfadeGain) {
      this.crossfadeGain.gain.cancelScheduledValues(now);
      this.crossfadeGain.gain.setValueAtTime(0.05, now);
      this.crossfadeGain.gain.linearRampToValueAtTime(1.0, now + 0.35);
    }

    this.startAmbientBed(pattern);
    this.nextNoteTime = now + 0.05;

    // Lookahead scheduler: schedules 140ms ahead on AudioContext clock for zero drift/jitter!
    this.schedulerId = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      if (this.muted || this.volume <= 0.01) {
        this.nextNoteTime = this.ctx.currentTime + 0.05;
        return;
      }
      const lookahead = this.ctx.currentTime + 0.14;
      if (this.nextNoteTime < this.ctx.currentTime - 0.25) {
        this.nextNoteTime = this.ctx.currentTime + 0.03;
      }
      while (this.nextNoteTime < lookahead) {
        this.scheduleStep(pattern, this.stepIndex, this.nextNoteTime);
        this.nextNoteTime += pattern.stepSec;
        this.stepIndex = (this.stepIndex + 1) % 32;
      }
    }, 35);
  }

  private scheduleTone(
    freq: number,
    when: number,
    dur: number,
    gainPeak: number,
    type: OscillatorType,
    attack = 0.02,
  ): void {
    if (!this.ctx || !this.filterNode || freq <= 0) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);

    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainPeak, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(when);
    osc.stop(when + dur + 0.03);
  }

  private scheduleWarDrum(when: number, accent: boolean): void {
    if (!this.ctx || !this.filterNode) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 112 : 82, when);
    osc.frequency.exponentialRampToValueAtTime(34, when + 0.14);

    g.gain.setValueAtTime(accent ? 0.44 : 0.25, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.16);

    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(when);
    osc.stop(when + 0.18);
  }

  private scheduleStep(pattern: ThemePattern, idx: number, when: number): void {
    const bass = pattern.bassNotes[idx % pattern.bassNotes.length] ?? 0;
    const arp = pattern.arpNotes[idx % pattern.arpNotes.length] ?? 0;
    const bell = pattern.bellNotes?.[idx % pattern.bellNotes.length] ?? 0;
    const stepSec = pattern.stepSec;

    if (bass > 0) {
      this.scheduleTone(midiToHz(bass), when, stepSec * 1.85, 0.28, 'sawtooth', 0.035);
    }
    if (arp > 0) {
      this.scheduleTone(midiToHz(arp), when, stepSec * 1.12, 0.17, 'triangle', 0.012);
    }
    if (bell > 0) {
      this.scheduleTone(midiToHz(bell), when, stepSec * 2.4, 0.12, 'sine', 0.01);
    }
    if (pattern.drums) {
      if (pattern.doubleDrums) {
        this.scheduleWarDrum(when, idx % 4 === 0);
      } else if (idx % 4 === 0 || idx % 4 === 2) {
        this.scheduleWarDrum(when, idx % 4 === 0);
      }
    }
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || this.volume <= 0.01) return;
    const now = ctx.currentTime + 0.02;
    const notes = [62, 66, 69, 74];
    notes.forEach((m, i) => {
      this.scheduleTone(midiToHz(m), now + i * 0.11, 0.78, 0.28, 'triangle', 0.02);
    });
  }

  playDeathRequiem(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || this.volume <= 0.01) return;
    const now = ctx.currentTime + 0.02;
    const notes = [57, 56, 53, 50];
    notes.forEach((m, i) => {
      this.scheduleTone(midiToHz(m), now + i * 0.18, 0.92, 0.26, 'sawtooth', 0.04);
    });
  }

  destroy(): void {
    this.stopLoop();
    this.stopAmbientBed();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.crossfadeGain = null;
      this.filterNode = null;
    }
  }
}

export type MusicTheme =
  | 'silent'
  | 'sanctuary'
  | 'catacombs'
  | 'necropolis'
  | 'caldera'
  | 'sanctum'
  | 'boss';

interface ThemePattern {
  stepMs: number;
  bassNotes: number[];
  arpNotes: number[];
  bellNotes?: number[];
  drums?: boolean;
  cutoffHz: number;
}

// MIDI note -> frequency Hz
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const PATTERNS: Record<Exclude<MusicTheme, 'silent'>, ThemePattern> = {
  // Calm candlelit cathedral lute & organ-pad motif in D Dorian
  sanctuary: {
    stepMs: 420,
    bassNotes: [50, 50, 50, 50, 48, 48, 48, 48, 45, 45, 45, 45, 48, 48, 50, 50],
    arpNotes: [62, 69, 74, 69, 60, 67, 72, 67, 57, 64, 69, 64, 60, 67, 69, 74],
    bellNotes: [74, 0, 0, 0, 72, 0, 0, 0, 69, 0, 0, 0, 72, 0, 74, 0],
    cutoffHz: 1450,
  },
  // Brooding Catacombs D-minor dungeon pulse
  catacombs: {
    stepMs: 310,
    bassNotes: [38, 0, 38, 41, 45, 0, 43, 41, 38, 0, 36, 38, 41, 0, 40, 38],
    arpNotes: [57, 62, 65, 62, 57, 64, 65, 64, 55, 60, 64, 60, 57, 61, 64, 61],
    cutoffHz: 1150,
  },
  // Haunted Cursed Necropolis E-Phrygian + ghostly crypt chimes
  necropolis: {
    stepMs: 300,
    bassNotes: [40, 0, 41, 40, 38, 0, 40, 38, 36, 0, 38, 40, 41, 0, 40, 36],
    arpNotes: [64, 65, 69, 65, 62, 64, 67, 64, 60, 64, 67, 64, 65, 64, 60, 59],
    bellNotes: [76, 0, 0, 77, 0, 0, 72, 0, 76, 0, 0, 71, 0, 0, 72, 0],
    cutoffHz: 1300,
  },
  // Volcanic Obsidian Caldera deep bass + war heartbeat
  caldera: {
    stepMs: 265,
    bassNotes: [36, 36, 39, 36, 43, 36, 41, 39, 36, 36, 39, 41, 43, 41, 39, 38],
    arpNotes: [55, 60, 63, 60, 58, 63, 65, 63, 55, 60, 62, 60, 58, 62, 63, 62],
    drums: true,
    cutoffHz: 1050,
  },
  // Ominous Abyssal Sanctum dark choir & iron march
  sanctum: {
    stepMs: 245,
    bassNotes: [34, 34, 37, 34, 41, 34, 40, 37, 34, 34, 37, 40, 41, 40, 37, 35],
    arpNotes: [58, 61, 65, 61, 56, 61, 64, 61, 58, 61, 65, 68, 65, 64, 61, 58],
    bellNotes: [70, 0, 0, 0, 73, 0, 0, 0, 77, 0, 0, 0, 76, 0, 73, 0],
    drums: true,
    cutoffHz: 1250,
  },
  // High-tension Raid Boss war-drums & gothic ostinato!
  boss: {
    stepMs: 185,
    bassNotes: [38, 38, 41, 38, 45, 38, 44, 41, 38, 38, 41, 43, 45, 44, 41, 40],
    arpNotes: [62, 65, 69, 65, 62, 68, 69, 68, 60, 65, 67, 65, 62, 67, 69, 70],
    drums: true,
    cutoffHz: 1750,
  },
};

/**
 * Zero-copyright procedural Dark-Medieval WebAudio Soundtrack Engine.
 * Crossfades cleanly between Sanctuary Lute, Biome Themes (-1..-4),
 * Raid Boss War-Drums, and Victory/Death Stingers with independent volume control.
 */
export class DarkMedievalMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private theme: MusicTheme = 'silent';
  private timerId: number | null = null;
  private stepIndex = 0;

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

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume * 0.24;

        this.filterNode.connect(this.masterGain);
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
    if (ctx && this.theme !== 'silent' && this.timerId === null) {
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
    if (next !== 'silent') {
      this.startLoop();
    }
  }

  private stopLoop(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private startLoop(): void {
    this.stopLoop();
    if (this.theme === 'silent') return;
    const pattern = PATTERNS[this.theme];
    if (this.filterNode && this.ctx) {
      this.filterNode.frequency.setTargetAtTime(pattern.cutoffHz, this.ctx.currentTime, 0.15);
    }

    this.timerId = window.setInterval(() => {
      if (this.muted || this.volume <= 0.01) return;
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.playStep(pattern, this.stepIndex);
      this.stepIndex = (this.stepIndex + 1) % 16;
    }, pattern.stepMs);
  }

  private playTone(
    freq: number,
    dur: number,
    gainPeak: number,
    type: OscillatorType,
    attack = 0.02,
  ): void {
    if (!this.ctx || !this.filterNode || freq <= 0) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private playWarDrum(accent: boolean): void {
    if (!this.ctx || !this.filterNode) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 105 : 78, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.14);

    g.gain.setValueAtTime(accent ? 0.42 : 0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(g);
    g.connect(this.filterNode);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  private playStep(pattern: ThemePattern, idx: number): void {
    const bass = pattern.bassNotes[idx % pattern.bassNotes.length] ?? 0;
    const arp = pattern.arpNotes[idx % pattern.arpNotes.length] ?? 0;
    const bell = pattern.bellNotes?.[idx % pattern.bellNotes.length] ?? 0;
    const stepSec = pattern.stepMs / 1000;

    if (bass > 0) {
      this.playTone(midiToHz(bass), stepSec * 1.85, 0.28, 'sawtooth', 0.04);
    }
    if (arp > 0) {
      this.playTone(midiToHz(arp), stepSec * 1.1, 0.17, 'triangle', 0.012);
    }
    if (bell > 0) {
      this.playTone(midiToHz(bell), stepSec * 2.4, 0.12, 'sine', 0.01);
    }
    if (pattern.drums && (idx % 4 === 0 || idx % 4 === 2)) {
      this.playWarDrum(idx % 4 === 0);
    }
  }

  playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || this.volume <= 0.01) return;
    const notes = [62, 66, 69, 74];
    notes.forEach((m, i) => {
      window.setTimeout(() => {
        this.playTone(midiToHz(m), 0.75, 0.28, 'triangle', 0.02);
      }, i * 110);
    });
  }

  playDeathRequiem(): void {
    const ctx = this.ensureContext();
    if (!ctx || this.muted || this.volume <= 0.01) return;
    const notes = [57, 56, 53, 50];
    notes.forEach((m, i) => {
      window.setTimeout(() => {
        this.playTone(midiToHz(m), 0.9, 0.26, 'sawtooth', 0.04);
      }, i * 180);
    });
  }

  destroy(): void {
    this.stopLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.filterNode = null;
    }
  }
}

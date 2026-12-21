import type { SimEvent } from '../sim/types';

/**
 * Throttled Day-1 Procedural Retro-RPG Web Audio SFX Engine.
 * Zero external audio assets required to start; cleanly swappable with recorded OGGs later.
 */
export class RetroSfxEngine {
  private ctx: AudioContext | null = null;
  private lastPlayed = new Map<string, number>();
  muted = false;
  volume = 0.5;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private canPlay(key: string, minGapMs = 45): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainScale = 0.25,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), t + duration);

    gain.gain.setValueAtTime(this.volume * gainScale, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  private playNoise(duration: number, filterFreq: number, gainScale = 0.22): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(this.volume * gainScale, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
  }

  handleEvent(ev: SimEvent): void {
    if (this.muted) return;

    switch (ev.type) {
      case 'shield_blocked':
        if (this.canPlay('poff', 60)) {
          this.playNoise(0.08, 900, 0.16);
          this.playTone(320, 180, 0.07, 'triangle', 0.16);
        }
        break;
      case 'armor_spark':
        if (this.canPlay('spark', 60)) {
          this.playTone(1350, 720, 0.08, 'square', 0.12);
        }
        break;
      case 'shield_broken':
        if (this.canPlay('shatter', 220)) {
          this.playNoise(0.24, 1600, 0.34);
          this.playTone(420, 90, 0.26, 'sawtooth', 0.28);
        }
        break;
      case 'magic_shield_shattered':
        if (this.canPlay('ms_break', 200)) {
          this.playTone(880, 140, 0.32, 'sawtooth', 0.26);
          this.playNoise(0.2, 2400, 0.22);
        }
        break;
      case 'mana_drained':
        if (this.canPlay('mana_drain', 150)) {
          this.playTone(640, 210, 0.24, 'sine', 0.24);
        }
        break;
      case 'damage_dealt':
        if (ev.immune) {
          if (this.canPlay('immune', 90)) this.playTone(220, 180, 0.06, 'sine', 0.1);
        } else if (ev.target === 'player') {
          if (this.canPlay('player_hit', 75)) {
            this.playTone(ev.manaAbsorbed ? 520 : 150, 70, 0.12, 'sawtooth', 0.24);
          }
        } else if (this.canPlay('mob_hit', 42)) {
          this.playTone(ev.crit ? 260 : 190, 80, ev.crit ? 0.13 : 0.08, 'triangle', ev.crit ? 0.28 : 0.17);
        }
        break;
      case 'spell_cast':
        if (!this.canPlay(`spell_${ev.spellId}`, 80)) break;
        if (ev.spellId.startsWith('heal') || ev.spellId === 'wound_mend' || ev.spellId === 'cure_poison') {
          this.playTone(520, 980, 0.22, 'sine', 0.22);
        } else if (ev.element === 'fire') {
          this.playNoise(0.28, 650, 0.28);
          this.playTone(220, 85, 0.25, 'sawtooth', 0.18);
        } else if (ev.element === 'energy' && ev.shape !== 'self') {
          this.playTone(760, 190, 0.22, 'sawtooth', 0.24);
          this.playNoise(0.14, 2800, 0.2);
        } else if (ev.element === 'physical' && ev.shape !== 'self') {
          this.playNoise(0.18, 1200, 0.26);
          this.playTone(300, 110, 0.18, 'square', 0.22);
        } else if (ev.spellId === 'arcane_shield' || ev.spellId === 'iron_guard') {
          this.playTone(340, 720, 0.28, 'triangle', 0.22);
        } else {
          this.playTone(440, 680, 0.16, 'triangle', 0.18);
        }
        break;
      case 'monster_wave_fired':
        if (this.canPlay('dragon_wave', 180)) {
          this.playNoise(0.35, 520, 0.34);
          this.playTone(170, 55, 0.34, 'sawtooth', 0.24);
        }
        break;
      case 'potion_used':
        if (this.canPlay('potion', 120)) {
          this.playTone(360, 620, 0.14, 'sine', 0.2);
        }
        break;
      case 'loot_collected':
        if (this.canPlay('loot', 65)) {
          this.playTone(ev.isRare ? 740 : 1120, ev.isRare ? 1480 : 1380, ev.isRare ? 0.24 : 0.08, 'triangle', ev.isRare ? 0.25 : 0.13);
        }
        break;
      case 'level_up':
        this.playTone(440, 660, 0.18, 'triangle', 0.25);
        setTimeout(() => this.playTone(660, 880, 0.28, 'triangle', 0.28), 140);
        break;
      case 'boss_spawned':
        this.playTone(130, 98, 0.7, 'sawtooth', 0.34);
        setTimeout(() => this.playTone(110, 75, 0.85, 'sawtooth', 0.32), 320);
        break;
      case 'player_died':
        this.playTone(220, 62, 0.65, 'sawtooth', 0.3);
        break;
    }
  }
}

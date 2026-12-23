import type { SimEvent } from '../sim/types';
import { sharedAudioBus } from './audioBus';

/**
 * Physical-Modeled Layered Foley SFX Engine (M5.1C).
 * Replaces generic oscillator pitch-sweeps with acoustic dark-medieval primitives:
 * inharmonic steel clangs, oak wood thuds, bowstring twangs, fire crackle swells,
 * crystalline ice shatters, liquid potion glugs, bronze coin clinks, and anti-fatigue hit pooling
 * routed through the unified Stone Catacomb Reverb & Master Compressor.
 */
export class RetroSfxEngine {
  private lastPlayed = new Map<string, number>();
  private recentHitCount = 0;
  private recentHitWindowStart = 0;
  private listenerX = 0;
  private lastHeartbeatMs = 0;
  muted = false;
  volume = 0.5;

  setListenerX(x: number): void {
    this.listenerX = x;
  }

  private jitter(base: number, amount = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * amount);
  }

  private canPlay(key: string, minGapMs = 45): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private computePan(worldX?: number): number {
    if (worldX === undefined) return 0;
    return Math.max(-0.72, Math.min(0.72, (worldX - this.listenerX) / 420));
  }

  private route(ctx: AudioContext, node: AudioNode, pan: number, wet = false): void {
    const master = sharedAudioBus.getMaster() ?? ctx.destination;
    const rev = wet ? sharedAudioBus.getReverbSend() : null;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.02) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      node.connect(panner);
      panner.connect(master);
      if (rev) panner.connect(rev);
    } else {
      node.connect(master);
      if (rev) node.connect(rev);
    }
  }

  /** Filtered pink/brown/white noise burst with optional filter frequency sweep (swishes, fire, stone, impacts) */
  private playNoiseBurst(opts: {
    kind?: 'white' | 'pink' | 'brown';
    dur: number;
    fStart: number;
    fEnd?: number;
    fType?: BiquadFilterType;
    q?: number;
    gain: number;
    delay?: number;
    pan?: number;
    wet?: boolean;
  }): void {
    if (this.muted) return;
    const ctx = sharedAudioBus.ensureContext();
    const buf = sharedAudioBus.getNoiseBuffer(opts.kind ?? 'pink');
    if (!ctx || !buf) return;

    const t = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = opts.fType ?? 'bandpass';
    filter.frequency.setValueAtTime(Math.max(50, opts.fStart), t);
    if (opts.fEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(50, opts.fEnd), t + opts.dur);
    }
    filter.Q.value = opts.q ?? 1.2;

    const g = ctx.createGain();
    const peak = Math.max(0.002, this.volume * opts.gain);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(peak, t + Math.min(0.012, opts.dur * 0.18));
    g.gain.exponentialRampToValueAtTime(0.0008, t + opts.dur);

    src.connect(filter);
    filter.connect(g);
    this.route(ctx, g, opts.pan ?? 0, Boolean(opts.wet));
    src.start(t, Math.random() * 0.45, opts.dur + 0.03);
  }

  /** Damped body/sub-thud (flesh impact, heavy stomp, frame drum hit, boss roar sub) */
  private playBodyThud(
    fStart: number,
    fEnd: number,
    dur: number,
    gain: number,
    pan = 0,
    delay = 0,
    wet = false,
  ): void {
    if (this.muted) return;
    const ctx = sharedAudioBus.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(28, fStart), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), t + dur);

    const peak = Math.max(0.002, this.volume * gain);
    g.gain.setValueAtTime(0.0008, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    osc.connect(g);
    this.route(ctx, g, pan, wet);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Inharmonic metallic modal ring (steel armor sparks, sword crits, coin clinks, ring latch) */
  private playModalMetal(
    baseHz: number,
    dur: number,
    gain: number,
    pan = 0,
    delay = 0,
    wet = true,
  ): void {
    if (this.muted) return;
    const ctx = sharedAudioBus.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const ratios = [1.0, 2.756, 5.404];
    const amps = [1.0, 0.46, 0.22];
    ratios.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(Math.min(11500, baseHz * ratio), t);
      const peak = Math.max(0.001, this.volume * gain * amps[idx]!);
      const pDur = dur * (idx === 0 ? 1.0 : idx === 1 ? 0.62 : 0.35);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0005, t + pDur);
      osc.connect(g);
      this.route(ctx, g, pan, wet);
      osc.start(t);
      osc.stop(t + pDur + 0.02);
    });
  }

  /** Hollow oak / wood resonant knock (shield block, barrel smash, muted cast-fail) */
  private playWoodThud(baseHz: number, gain: number, pan = 0, delay = 0, wet = false): void {
    this.playBodyThud(baseHz, baseHz * 0.62, 0.065, gain, pan, delay, wet);
    this.playBodyThud(baseHz * 1.84, baseHz * 1.55, 0.042, gain * 0.42, pan, delay, wet);
    this.playNoiseBurst({
      kind: 'pink',
      dur: 0.045,
      fStart: baseHz * 3.8,
      fEnd: baseHz * 1.6,
      fType: 'bandpass',
      q: 1.8,
      gain: gain * 0.55,
      delay,
      pan,
      wet,
    });
  }

  /** Layered roaring fire burst + crisp ember crackle impulses */
  private playFireFoley(dur: number, gain: number, pan = 0, wet = true): void {
    this.playNoiseBurst({
      kind: 'brown',
      dur,
      fStart: 240,
      fEnd: 920,
      fType: 'lowpass',
      q: 0.9,
      gain: gain * 0.95,
      pan,
      wet,
    });
    this.playNoiseBurst({
      kind: 'pink',
      dur: dur * 0.72,
      fStart: 1350,
      fEnd: 460,
      fType: 'bandpass',
      q: 1.1,
      gain: gain * 0.45,
      delay: 0.015,
      pan,
      wet,
    });
    // 3 micro-crackle pops
    for (let i = 0; i < 3; i++) {
      this.playNoiseBurst({
        kind: 'white',
        dur: 0.018,
        fStart: 2800 + Math.random() * 2600,
        fType: 'bandpass',
        q: 2.8,
        gain: gain * 0.25,
        delay: i * 0.038 + Math.random() * 0.02,
        pan,
        wet: false,
      });
    }
  }

  /** Crystalline staggered ice glass tinkles + frosty crunch */
  private playIceFoley(gain: number, pan = 0, heavy = false): void {
    const count = heavy ? 5 : 3;
    for (let i = 0; i < count; i++) {
      this.playModalMetal(
        this.jitter(2200 + i * 480, 0.12),
        heavy ? 0.16 : 0.09,
        gain * 0.34,
        pan,
        i * 0.018,
        true,
      );
    }
    this.playNoiseBurst({
      kind: 'pink',
      dur: heavy ? 0.16 : 0.08,
      fStart: 4200,
      fEnd: 1600,
      fType: 'highpass',
      gain: gain * 0.45,
      pan,
      wet: true,
    });
  }

  /** Warm cathedral harp/bell shimmer for Holy / Healing / Shrines (never a siren sweep!) */
  private playHarpChord(notesHz: number[], gain: number, pan = 0): void {
    notesHz.forEach((hz, idx) => {
      this.playModalMetal(hz, 0.32, gain * 0.4, pan, idx * 0.045, true);
    });
  }

  /** Organic liquid glug for HP/MP potions */
  private playLiquidGlug(gain: number): void {
    for (let i = 0; i < 3; i++) {
      this.playNoiseBurst({
        kind: 'pink',
        dur: 0.055,
        fStart: 320 + i * 110,
        fEnd: 680 + i * 140,
        fType: 'bandpass',
        q: 4.2,
        gain: gain * (0.75 + i * 0.12),
        delay: i * 0.055,
        pan: 0,
        wet: false,
      });
    }
  }

  /** Subtle double-thump danger heartbeat during in-run combat when hero drops below 25% HP */
  tickLowHpHeartbeat(hpFrac: number): void {
    if (this.muted || hpFrac <= 0 || hpFrac >= 0.25) return;
    const now = performance.now();
    const interval = hpFrac < 0.14 ? 720 : 980;
    if (now - this.lastHeartbeatMs < interval) return;
    this.lastHeartbeatMs = now;
    this.playBodyThud(66, 36, 0.12, 0.24, 0, 0, false);
    this.playBodyThud(58, 33, 0.13, 0.17, 0, 0.16, false);
  }

  handleEvent(ev: SimEvent): void {
    if (this.muted) return;
    const evX = 'x' in ev && typeof ev.x === 'number' ? ev.x : undefined;
    const pan = this.computePan(evX);

    switch (ev.type) {
      case 'auto_attack':
        if (ev.kind === 'melee') {
          if (this.canPlay('melee_swing', 85)) {
            // Swept blade air-cut swoosh + subtle hilt shift
            this.playNoiseBurst({
              kind: 'pink',
              dur: 0.11,
              fStart: this.jitter(1750),
              fEnd: this.jitter(480),
              fType: 'bandpass',
              q: 1.6,
              gain: 0.16,
              pan,
            });
            this.playBodyThud(this.jitter(165), 75, 0.06, 0.09, pan);
          }
        } else if (ev.kind === 'arrow') {
          if (this.canPlay('arrow_shoot', 78)) {
            // Bowstring gut twang + crisp fletching air whip
            this.playBodyThud(this.jitter(195), this.jitter(115), 0.075, 0.16, pan);
            this.playNoiseBurst({
              kind: 'pink',
              dur: 0.05,
              fStart: this.jitter(3600),
              fEnd: this.jitter(1700),
              fType: 'highpass',
              gain: 0.12,
              pan,
            });
          }
        } else if (this.canPlay('wand_shoot', 85)) {
          if (ev.element === 'ice') {
            this.playIceFoley(0.14, pan, false);
          } else if (ev.element === 'fire') {
            this.playFireFoley(0.11, 0.14, pan, false);
          } else {
            // Soft arcane staff flick
            this.playNoiseBurst({
              kind: 'pink',
              dur: 0.08,
              fStart: 2200,
              fEnd: 920,
              fType: 'bandpass',
              q: 2.0,
              gain: 0.12,
              pan,
              wet: true,
            });
            this.playModalMetal(this.jitter(820), 0.08, 0.08, pan, 0, true);
          }
        }
        break;

      case 'shield_blocked':
        if (this.canPlay('poff', 60)) {
          // Hollow oak shield thud + leather strap rattle
          this.playWoodThud(this.jitter(215), 0.22, pan, 0, true);
        }
        break;

      case 'armor_spark':
        if (this.canPlay('spark', 60)) {
          // True inharmonic steel-on-plate clang (zero square waves!)
          this.playModalMetal(this.jitter(1680), 0.09, 0.16, pan, 0, true);
          this.playNoiseBurst({ kind: 'white', dur: 0.02, fStart: 3800, fType: 'highpass', gain: 0.09, pan });
        }
        break;

      case 'shield_broken':
        if (this.canPlay('shatter', 220)) {
          // Multi-transient splintering oak + heavy dropped iron rim
          sharedAudioBus.duckMusic(0.68, 0.2);
          this.playWoodThud(190, 0.34, pan, 0, true);
          this.playWoodThud(265, 0.28, pan, 0.035, true);
          this.playWoodThud(145, 0.3, pan, 0.075, true);
          this.playModalMetal(780, 0.26, 0.2, pan, 0.04, true);
        }
        break;

      case 'magic_shield_shattered':
        if (this.canPlay('ms_break', 220)) {
          sharedAudioBus.duckMusic(0.68, 0.2);
          this.playIceFoley(0.32, pan, true);
          this.playBodyThud(160, 48, 0.24, 0.26, pan, 0, true);
        }
        break;

      case 'mana_drained':
        if (this.canPlay('mana_drain', 150)) {
          this.playNoiseBurst({
            kind: 'pink',
            dur: 0.22,
            fStart: 1400,
            fEnd: 280,
            fType: 'bandpass',
            q: 2.6,
            gain: 0.2,
            pan,
            wet: true,
          });
          this.playBodyThud(240, 95, 0.18, 0.16, pan);
        }
        break;

      case 'damage_dealt':
        if (ev.immune) {
          if (this.canPlay('immune', 95)) {
            this.playWoodThud(140, 0.12, pan);
          }
        } else if (ev.target === 'player') {
          if (this.canPlay('player_hit', 75)) {
            if (ev.manaAbsorbed) {
              this.playModalMetal(this.jitter(640), 0.11, 0.15, 0, 0, true);
              this.playNoiseBurst({ kind: 'pink', dur: 0.06, fStart: 1900, fEnd: 700, gain: 0.12 });
            } else {
              // Heavy armored/flesh impact thump
              this.playBodyThud(this.jitter(128), 46, 0.14, 0.28, 0);
              this.playNoiseBurst({ kind: 'brown', dur: 0.09, fStart: 540, fType: 'lowpass', gain: 0.22 });
            }
          }
        } else if (this.canPlay('mob_hit', 46)) {
          // Anti-fatigue voice scaling during rapid AoE storms
          const now = performance.now();
          if (now - this.recentHitWindowStart > 280) {
            this.recentHitWindowStart = now;
            this.recentHitCount = 0;
          }
          this.recentHitCount += 1;
          const fatigueAtten = Math.max(0.45, 1 - (this.recentHitCount - 1) * 0.14);

          if (ev.crit) {
            // Weighty flesh crunch + bright steel harmonic ring!
            this.playBodyThud(this.jitter(148), 52, 0.13, 0.28, pan);
            this.playModalMetal(this.jitter(1320), 0.15, 0.22, pan, 0.01, true);
            this.playNoiseBurst({ kind: 'pink', dur: 0.08, fStart: 2200, fEnd: 700, gain: 0.18, pan, wet: true });
          } else if (ev.element === 'fire') {
            this.playFireFoley(0.09, 0.16 * fatigueAtten, pan, false);
          } else if (ev.element === 'ice') {
            this.playIceFoley(0.16 * fatigueAtten, pan, false);
          } else if (ev.element === 'energy') {
            this.playNoiseBurst({
              kind: 'white',
              dur: 0.065,
              fStart: this.jitter(2900),
              fEnd: 900,
              fType: 'bandpass',
              q: 1.8,
              gain: 0.14 * fatigueAtten,
              pan,
            });
            this.playBodyThud(185, 78, 0.07, 0.12 * fatigueAtten, pan);
          } else if (ev.element === 'holy') {
            this.playModalMetal(this.jitter(980), 0.12, 0.14 * fatigueAtten, pan, 0, true);
          } else if (ev.element === 'death') {
            this.playBodyThud(110, 44, 0.12, 0.18 * fatigueAtten, pan);
            this.playNoiseBurst({ kind: 'brown', dur: 0.09, fStart: 420, fType: 'lowpass', gain: 0.14 * fatigueAtten, pan });
          } else if (ev.element === 'earth') {
            this.playWoodThud(this.jitter(145), 0.17 * fatigueAtten, pan);
          } else {
            // Physical flesh/bone impact thud (zero toy-synth beep!)
            this.playBodyThud(this.jitter(135), 54, 0.08, 0.19 * fatigueAtten, pan);
            this.playNoiseBurst({
              kind: 'pink',
              dur: 0.055,
              fStart: this.jitter(1250),
              fEnd: 420,
              fType: 'bandpass',
              gain: 0.13 * fatigueAtten,
              pan,
            });
          }
        }
        break;

      case 'monster_killed':
        if (ev.isBoss) {
          sharedAudioBus.duckMusic(0.5, 0.5);
          this.playBodyThud(105, 30, 0.55, 0.42, pan, 0, true);
          this.playNoiseBurst({ kind: 'brown', dur: 0.48, fStart: 480, fEnd: 110, fType: 'lowpass', gain: 0.36, pan, wet: true });
          this.playHarpChord([440, 554, 659], 0.28, pan);
        } else if (this.canPlay('mob_kill', 65)) {
          // Organic heavy collapse thump
          this.playBodyThud(this.jitter(115), 42, 0.12, 0.17, pan);
          this.playNoiseBurst({ kind: 'brown', dur: 0.09, fStart: 560, fEnd: 180, fType: 'lowpass', gain: 0.15, pan });
        }
        break;

      case 'spell_cast':
        if (!this.canPlay(`spell_${ev.spellId}`, 80)) break;
        if (ev.heavy) {
          sharedAudioBus.duckMusic(0.65, 0.26);
          this.playBodyThud(98, 32, 0.36, 0.36, pan, 0, true);
        }
        if (
          ev.spellId.startsWith('heal') ||
          ev.spellId === 'wound_mend' ||
          ev.spellId === 'natures_mend' ||
          ev.spellId === 'cure_poison' ||
          ev.spellId === 'rune_vitality'
        ) {
          this.playHarpChord([523.25, 659.25, 783.99], 0.24, pan);
        } else if (ev.spellId === 'rune_death') {
          this.playBodyThud(135, 38, 0.28, 0.3, pan, 0, true);
          this.playNoiseBurst({ kind: 'brown', dur: 0.22, fStart: 520, fEnd: 140, fType: 'lowpass', gain: 0.26, pan, wet: true });
        } else if (ev.element === 'fire') {
          this.playFireFoley(ev.heavy ? 0.38 : 0.24, ev.heavy ? 0.32 : 0.24, pan, true);
        } else if (ev.element === 'ice') {
          this.playIceFoley(ev.heavy ? 0.3 : 0.22, pan, ev.heavy);
        } else if (ev.element === 'holy') {
          this.playHarpChord([587.33, 880, 1174.66], ev.heavy ? 0.3 : 0.22, pan);
        } else if (ev.element === 'earth') {
          this.playWoodThud(118, 0.28, pan, 0, true);
          this.playNoiseBurst({ kind: 'brown', dur: 0.24, fStart: 480, fEnd: 140, fType: 'lowpass', gain: 0.28, pan, wet: true });
        } else if (ev.element === 'energy' && ev.shape !== 'self') {
          this.playNoiseBurst({ kind: 'white', dur: 0.18, fStart: 3600, fEnd: 650, fType: 'bandpass', q: 1.5, gain: 0.24, pan, wet: true });
          this.playBodyThud(190, 62, 0.16, 0.2, pan, 0, true);
        } else if (ev.element === 'physical' && ev.shape !== 'self') {
          this.playNoiseBurst({ kind: 'pink', dur: 0.17, fStart: 1850, fEnd: 420, fType: 'bandpass', q: 1.3, gain: 0.26, pan, wet: ev.heavy });
          this.playModalMetal(this.jitter(920), 0.14, 0.16, pan, 0.01, true);
        } else if (ev.spellId === 'arcane_shield' || ev.spellId === 'iron_guard' || ev.spellId === 'radiant_ward') {
          this.playModalMetal(440, 0.28, 0.2, pan, 0, true);
          this.playModalMetal(660, 0.24, 0.14, pan, 0.05, true);
        } else {
          this.playNoiseBurst({ kind: 'pink', dur: 0.14, fStart: 1200, fEnd: 540, gain: 0.16, pan, wet: true });
        }
        break;

      case 'telegraph_started':
        if (ev.kind === 'melee') {
          if (this.canPlay('tele_melee', 180)) {
            this.playNoiseBurst({ kind: 'pink', dur: 0.14, fStart: 420, fEnd: 1150, gain: ev.isBoss ? 0.17 : 0.1, pan });
          }
        } else if (ev.kind === 'fire_wave' || ev.isBoss) {
          if (this.canPlay('tele_wave', 240)) {
            // Inhale breath riser (air sucking in before dragon/boss wave!)
            this.playNoiseBurst({
              kind: 'brown',
              dur: 0.28,
              fStart: 180,
              fEnd: 920,
              fType: 'bandpass',
              q: 1.4,
              gain: ev.isBoss ? 0.24 : 0.16,
              pan,
              wet: true,
            });
          }
        } else if (ev.kind === 'life_drain' || ev.kind === 'mana_drain') {
          if (this.canPlay('tele_drain', 250)) {
            this.playNoiseBurst({ kind: 'pink', dur: 0.18, fStart: 500, fEnd: 1200, q: 2.2, gain: 0.12, pan });
          }
        }
        break;

      case 'monster_vanished':
        if (this.canPlay('vanish', 180)) {
          this.playNoiseBurst({ kind: 'pink', dur: 0.22, fStart: 1500, fEnd: 320, fType: 'bandpass', gain: 0.2, pan, wet: true });
        }
        break;

      case 'monster_wave_fired':
        if (this.canPlay('dragon_wave', 170)) {
          if (ev.element === 'death') {
            this.playBodyThud(125, 36, 0.38, 0.28, pan, 0, true);
            this.playNoiseBurst({ kind: 'brown', dur: 0.34, fStart: 420, fEnd: 120, fType: 'lowpass', gain: 0.28, pan, wet: true });
          } else if (ev.element === 'earth') {
            this.playNoiseBurst({ kind: 'brown', dur: 0.34, fStart: 780, fEnd: 240, fType: 'bandpass', gain: 0.28, pan, wet: true });
          } else {
            this.playFireFoley(0.38, 0.34, pan, true);
          }
        }
        break;

      case 'ring_swapped':
        if (this.canPlay('ring_swap', 90)) {
          // Soft brass/silver clasp click
          this.playModalMetal(2150, 0.06, 0.15, 0, 0, false);
          this.playModalMetal(2950, 0.05, 0.11, 0, 0.03, false);
        }
        break;

      case 'waygate_opened':
        this.playHarpChord([392, 587.33, 783.99], 0.26, pan);
        break;

      case 'wave_surge':
        sharedAudioBus.duckMusic(0.68, 0.35);
        this.playBodyThud(92, 46, 0.42, 0.32, 0, 0, true);
        this.playNoiseBurst({ kind: 'brown', dur: 0.46, fStart: 320, fEnd: 160, fType: 'bandpass', q: 2.2, gain: 0.24, wet: true });
        break;

      case 'potion_used':
        if (this.canPlay('potion', 110)) {
          this.playLiquidGlug(0.22);
        }
        break;

      case 'loot_dropped':
        if (ev.isRare && this.canPlay('rare_drop', 180)) {
          // Resonant medieval silver/gold chalice drop chime!
          this.playModalMetal(1046.5, 0.36, 0.22, pan, 0, true);
          this.playModalMetal(1568.0, 0.42, 0.2, pan, 0.075, true);
        }
        break;

      case 'loot_collected':
        if (this.canPlay('loot', 60)) {
          if (ev.isRare) {
            this.playHarpChord([784, 1174.66, 1568], 0.24, 0);
          } else {
            // Crisp staggered bronze coin clinks!
            this.playModalMetal(this.jitter(3600), 0.055, 0.11, 0, 0, false);
            this.playModalMetal(this.jitter(4450), 0.05, 0.09, 0, 0.032, false);
          }
        }
        break;

      case 'cast_failed':
        if (this.canPlay('cast_fail', 240)) {
          // Dull muted wood/stone knock (no harsh square-wave buzz!)
          this.playWoodThud(155, 0.14, 0);
        }
        break;

      case 'level_up':
        sharedAudioBus.duckMusic(0.62, 0.45);
        this.playHarpChord([440, 554.37, 659.25, 880], 0.3, 0);
        break;

      case 'boss_spawned':
        sharedAudioBus.duckMusic(0.55, 0.65);
        this.playBodyThud(86, 32, 0.68, 0.4, 0, 0, true);
        this.playNoiseBurst({ kind: 'brown', dur: 0.72, fStart: 280, fEnd: 95, fType: 'lowpass', gain: 0.34, wet: true });
        break;

      case 'boss_phase2':
        sharedAudioBus.duckMusic(0.5, 0.6);
        this.playBodyThud(112, 30, 0.72, 0.42, pan, 0, true);
        this.playNoiseBurst({ kind: 'brown', dur: 0.62, fStart: 540, fEnd: 110, fType: 'lowpass', gain: 0.36, pan, wet: true });
        this.playModalMetal(220, 0.55, 0.2, pan, 0.06, true);
        break;

      case 'elite_spawned':
        if (this.canPlay('elite_horn', 450)) {
          this.playBodyThud(145, 78, 0.34, 0.24, pan, 0, true);
          this.playModalMetal(293.66, 0.38, 0.18, pan, 0.08, true);
        }
        break;

      case 'boss_pattern_fired':
        if (this.canPlay('boss_pattern', 280)) {
          this.playBodyThud(115, 42, 0.42, 0.32, pan, 0, true);
          this.playNoiseBurst({ kind: 'brown', dur: 0.34, fStart: 620, fEnd: 180, fType: 'bandpass', gain: 0.28, pan, wet: true });
        }
        break;

      case 'molten_explosion':
        if (this.canPlay('molten_boom', 120)) {
          this.playBodyThud(108, 28, 0.38, 0.38, pan, 0, true);
          this.playFireFoley(0.42, 0.36, pan, true);
        }
        break;

      case 'prop_destroyed':
        if (this.canPlay('barrel_break', 90)) {
          this.playWoodThud(this.jitter(175), 0.26, pan, 0, true);
          this.playWoodThud(this.jitter(285), 0.2, pan, 0.03, true);
        }
        break;

      case 'prop_activated':
        if (ev.kind === 'cursed_chest' || ev.kind === 'boss_bell') {
          // Deep iron bell toll / unsealing lock clang!
          this.playModalMetal(ev.kind === 'boss_bell' ? 196 : 260, 0.68, 0.3, pan, 0, true);
          this.playBodyThud(110, 46, 0.36, 0.26, pan, 0, true);
        } else if (ev.kind === 'shrine_fury') {
          this.playFireFoley(0.32, 0.26, pan, true);
          this.playModalMetal(440, 0.32, 0.18, pan, 0.04, true);
        } else {
          this.playHarpChord([523.25, 783.99, 1046.5], 0.26, pan);
        }
        break;

      case 'cursed_chest_unlocked':
        this.playHarpChord([523.25, 659.25, 783.99, 1046.5], 0.28, pan);
        break;

      case 'tombstone_resolved':
        this.playHarpChord(ev.choice === 'consecrate' ? [392, 523.25, 659.25, 783.99] : [523.25, 783.99, 1046.5], 0.26, pan);
        break;

      case 'keystone_proc':
        if (this.canPlay(`keystone_${ev.keystoneId}`, 150)) {
          this.playModalMetal(this.jitter(740), 0.18, 0.2, pan, 0, true);
          this.playModalMetal(this.jitter(1110), 0.16, 0.16, pan, 0.04, true);
        }
        break;

      case 'player_died':
        this.playBodyThud(95, 30, 0.62, 0.38, 0, 0, true);
        break;
    }
  }
}

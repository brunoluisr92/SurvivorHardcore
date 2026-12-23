import type { SimEvent } from '../sim/types';

/**
 * Spatial Dark-Medieval Procedural Web Audio SFX Engine (M5.0B).
 * Routes through a master DynamicsCompressorNode + short procedural stone-catacomb reverb send,
 * stereo panning relative to cameraX, heavy ultimate bass layers, detonation risers,
 * ring-swap clicks, wave-surge horns, and low-HP danger heartbeat.
 */
export class RetroSfxEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();
  private listenerX = 0;
  private lastHeartbeatMs = 0;
  muted = false;
  volume = 0.5;

  setListenerX(x: number): void {
    this.listenerX = x;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();

        // Master DynamicsCompressor prevents clipping during chaotic multi-mob Ultimates!
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 16;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.12;
        comp.connect(this.ctx.destination);
        this.compressor = comp;

        // Lightweight procedural stone-catacomb impulse reverb (0.42s exponential tail)
        const reverb = this.ctx.createConvolver();
        const irLen = Math.floor(this.ctx.sampleRate * 0.42);
        const irBuf = this.ctx.createBuffer(2, irLen, this.ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const data = irBuf.getChannelData(ch);
          for (let i = 0; i < irLen; i++) {
            const decay = Math.pow(1 - i / irLen, 2.8);
            data[i] = (Math.random() * 2 - 1) * decay * 0.35;
          }
        }
        reverb.buffer = irBuf;
        const send = this.ctx.createGain();
        send.gain.value = 0.22;
        send.connect(reverb);
        reverb.connect(comp);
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

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.noiseBuffer || this.noiseBuffer.sampleRate !== ctx.sampleRate) {
      const len = Math.floor(ctx.sampleRate * 1.0);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.noiseBuffer;
  }

  private jitter(base: number, amount = 0.09): number {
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
    return Math.max(-0.75, Math.min(0.75, (worldX - this.listenerX) / 420));
  }

  private routeOutput(ctx: AudioContext, source: AudioNode, panVal: number, wetReverb: boolean): void {
    const dest = this.compressor ?? ctx.destination;
    if (typeof ctx.createStereoPanner === 'function' && Math.abs(panVal) > 0.02) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = panVal;
      source.connect(panner);
      panner.connect(dest);
      if (wetReverb && this.reverbSend) panner.connect(this.reverbSend);
    } else {
      source.connect(dest);
      if (wetReverb && this.reverbSend) source.connect(this.reverbSend);
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainScale = 0.25,
    delay = 0,
    pan = 0,
    wetReverb = false,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freqStart), t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), t + duration);

    const peak = Math.max(0.002, this.volume * gainScale);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + Math.min(0.012, duration * 0.15));
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    this.routeOutput(ctx, gain, pan, wetReverb);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private playNoise(
    duration: number,
    filterFreq: number,
    gainScale = 0.22,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.4,
    delay = 0,
    pan = 0,
    wetReverb = false,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = Math.max(60, filterFreq);
    filter.Q.value = q;

    const gain = ctx.createGain();
    const t = ctx.currentTime + delay;
    const peak = Math.max(0.002, this.volume * gainScale);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peak, t + Math.min(0.01, duration * 0.18));
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    src.connect(filter);
    filter.connect(gain);
    this.routeOutput(ctx, gain, pan, wetReverb);
    src.start(t, Math.random() * 0.35, duration + 0.02);
  }

  /** Subtle double-thump danger heartbeat during in-run combat when hero drops below 25% HP. */
  tickLowHpHeartbeat(hpFrac: number): void {
    if (this.muted || hpFrac <= 0 || hpFrac >= 0.25) return;
    const now = performance.now();
    const interval = hpFrac < 0.14 ? 720 : 980;
    if (now - this.lastHeartbeatMs < interval) return;
    this.lastHeartbeatMs = now;
    this.playTone(68, 38, 0.11, 'sine', 0.22, 0, 0, false);
    this.playTone(58, 34, 0.13, 'sine', 0.16, 0.15, 0, false);
  }

  handleEvent(ev: SimEvent): void {
    if (this.muted) return;
    const evX = 'x' in ev && typeof ev.x === 'number' ? ev.x : undefined;
    const pan = this.computePan(evX);

    switch (ev.type) {
      case 'auto_attack':
        if (ev.kind === 'melee') {
          if (this.canPlay('melee_swing', 80)) {
            this.playNoise(0.1, this.jitter(1450), 0.14, 'bandpass', 1.8, 0, pan);
            this.playTone(this.jitter(290), this.jitter(115), 0.08, 'triangle', 0.13, 0, pan);
          }
        } else if (ev.kind === 'arrow') {
          if (this.canPlay('arrow_shoot', 75)) {
            this.playTone(this.jitter(620), this.jitter(240), 0.075, 'triangle', 0.14, 0, pan);
            this.playNoise(0.05, this.jitter(2600), 0.09, 'highpass', 1.0, 0, pan);
          }
        } else if (this.canPlay('wand_shoot', 80)) {
          if (ev.element === 'ice') {
            this.playTone(this.jitter(1180), this.jitter(720), 0.09, 'sine', 0.12, 0, pan);
          } else if (ev.element === 'fire') {
            this.playNoise(0.09, this.jitter(820), 0.12, 'bandpass', 1.4, 0, pan);
            this.playTone(this.jitter(360), this.jitter(180), 0.08, 'sawtooth', 0.08, 0, pan);
          } else {
            this.playTone(this.jitter(760), this.jitter(410), 0.085, 'triangle', 0.12, 0, pan);
          }
        }
        break;

      case 'shield_blocked':
        if (this.canPlay('poff', 55)) {
          this.playNoise(0.09, this.jitter(1050), 0.19, 'bandpass', 1.3, 0, pan);
          this.playTone(this.jitter(340), this.jitter(155), 0.08, 'triangle', 0.19, 0, pan);
        }
        break;

      case 'armor_spark':
        if (this.canPlay('spark', 55)) {
          this.playTone(this.jitter(1680), this.jitter(920), 0.08, 'square', 0.11, 0, pan);
          this.playTone(this.jitter(2400), this.jitter(1400), 0.06, 'sine', 0.1, 0, pan);
        }
        break;

      case 'shield_broken':
        if (this.canPlay('shatter', 200)) {
          this.playNoise(0.26, 1550, 0.36, 'bandpass', 1.0, 0, pan, true);
          this.playTone(460, 82, 0.28, 'sawtooth', 0.3, 0, pan, true);
          this.playTone(920, 310, 0.16, 'square', 0.14, 0.03, pan);
        }
        break;

      case 'magic_shield_shattered':
        if (this.canPlay('ms_break', 200)) {
          this.playTone(960, 140, 0.34, 'sawtooth', 0.28, 0, pan, true);
          this.playNoise(0.24, 2800, 0.26, 'highpass', 0.9, 0, pan, true);
          this.playTone(1440, 620, 0.14, 'sine', 0.16, 0.04, pan);
        }
        break;

      case 'mana_drained':
        if (this.canPlay('mana_drain', 140)) {
          this.playTone(this.jitter(660), this.jitter(195), 0.24, 'sine', 0.24, 0, pan);
          this.playTone(this.jitter(440), this.jitter(130), 0.22, 'triangle', 0.14, 0.03, pan);
        }
        break;

      case 'damage_dealt':
        if (ev.immune) {
          if (this.canPlay('immune', 85)) {
            this.playTone(this.jitter(220), 170, 0.06, 'sine', 0.11, 0, pan);
          }
        } else if (ev.target === 'player') {
          if (this.canPlay('player_hit', 70)) {
            if (ev.manaAbsorbed) {
              this.playTone(this.jitter(540), this.jitter(290), 0.1, 'sine', 0.2, 0, 0);
              this.playNoise(0.06, 2200, 0.08, 'highpass', 1.2, 0, 0);
            } else {
              this.playTone(this.jitter(155), 62, 0.13, 'sawtooth', 0.26, 0, 0);
              this.playNoise(0.08, 480, 0.18, 'lowpass', 1.2, 0, 0);
            }
          }
        } else if (this.canPlay('mob_hit', 38)) {
          if (ev.crit) {
            this.playNoise(0.11, this.jitter(1900), 0.24, 'bandpass', 1.2, 0, pan, true);
            this.playTone(this.jitter(360), this.jitter(120), 0.14, 'sawtooth', 0.26, 0, pan);
            this.playTone(this.jitter(980), this.jitter(1460), 0.1, 'triangle', 0.18, 0.02, pan, true);
          } else if (ev.element === 'fire') {
            this.playNoise(0.08, this.jitter(950), 0.14, 'bandpass', 1.4, 0, pan);
            this.playTone(this.jitter(220), 95, 0.08, 'sawtooth', 0.11, 0, pan);
          } else if (ev.element === 'ice') {
            this.playTone(this.jitter(1320), this.jitter(640), 0.08, 'triangle', 0.14, 0, pan);
            this.playNoise(0.05, 3400, 0.1, 'highpass', 1.2, 0, pan);
          } else if (ev.element === 'energy') {
            this.playTone(this.jitter(820), this.jitter(260), 0.075, 'sawtooth', 0.13, 0, pan);
          } else if (ev.element === 'holy') {
            this.playTone(this.jitter(880), this.jitter(1180), 0.09, 'sine', 0.15, 0, pan);
          } else if (ev.element === 'death') {
            this.playTone(this.jitter(190), 68, 0.11, 'sawtooth', 0.17, 0, pan);
          } else if (ev.element === 'earth') {
            this.playNoise(0.08, this.jitter(520), 0.15, 'lowpass', 1.2, 0, pan);
            this.playTone(this.jitter(185), 85, 0.08, 'triangle', 0.13, 0, pan);
          } else {
            this.playNoise(0.065, this.jitter(1150), 0.13, 'bandpass', 1.4, 0, pan);
            this.playTone(this.jitter(210), 82, 0.08, 'triangle', 0.16, 0, pan);
          }
        }
        break;

      case 'monster_killed':
        if (ev.isBoss) {
          this.playNoise(0.45, 420, 0.36, 'lowpass', 1.2, 0, pan, true);
          this.playTone(180, 44, 0.52, 'sawtooth', 0.34, 0, pan, true);
          this.playTone(520, 780, 0.28, 'triangle', 0.24, 0.14, pan, true);
        } else if (this.canPlay('mob_kill', 60)) {
          this.playNoise(0.09, this.jitter(640), 0.14, 'lowpass', 1.2, 0, pan);
          this.playTone(this.jitter(165), 62, 0.1, 'triangle', 0.14, 0, pan);
        }
        break;

      case 'spell_cast':
        if (!this.canPlay(`spell_${ev.spellId}`, 75)) break;
        // Heavy Ultimate sub-bass impact layer!
        if (ev.heavy) {
          this.playTone(115, 36, 0.34, 'sine', 0.36, 0, pan, true);
          this.playNoise(0.24, 380, 0.24, 'lowpass', 1.1, 0, pan, true);
        }
        if (
          ev.spellId.startsWith('heal') ||
          ev.spellId === 'wound_mend' ||
          ev.spellId === 'natures_mend' ||
          ev.spellId === 'cure_poison' ||
          ev.spellId === 'rune_vitality'
        ) {
          this.playTone(this.jitter(520), this.jitter(980), 0.22, 'sine', 0.2, 0, pan, true);
          this.playTone(this.jitter(780), this.jitter(1320), 0.16, 'triangle', 0.12, 0.05, pan, true);
        } else if (ev.spellId === 'rune_death') {
          this.playTone(260, 68, 0.24, 'sawtooth', 0.26, 0, pan, true);
          this.playNoise(0.18, 460, 0.22, 'lowpass', 1.2, 0, pan, true);
        } else if (ev.element === 'fire') {
          this.playNoise(0.28, this.jitter(650), 0.28, 'bandpass', 1.2, 0, pan, ev.heavy);
          this.playTone(this.jitter(220), 85, 0.24, 'sawtooth', 0.18, 0, pan, ev.heavy);
        } else if (ev.element === 'ice') {
          this.playTone(this.jitter(1280), this.jitter(520), 0.22, 'triangle', 0.2, 0, pan, true);
          this.playNoise(0.16, 3200, 0.18, 'highpass', 1.1, 0, pan);
        } else if (ev.element === 'holy') {
          this.playTone(this.jitter(660), this.jitter(1320), 0.24, 'sine', 0.2, 0, pan, true);
          this.playTone(this.jitter(990), this.jitter(1660), 0.18, 'triangle', 0.14, 0.04, pan, true);
        } else if (ev.element === 'earth') {
          this.playNoise(0.24, this.jitter(440), 0.25, 'lowpass', 1.2, 0, pan, ev.heavy);
          this.playTone(this.jitter(160), 68, 0.22, 'triangle', 0.2, 0, pan);
        } else if (ev.element === 'energy' && ev.shape !== 'self') {
          this.playTone(this.jitter(780), this.jitter(190), 0.22, 'sawtooth', 0.24, 0, pan, true);
          this.playNoise(0.15, 2900, 0.2, 'bandpass', 1.4, 0, pan);
        } else if (ev.element === 'physical' && ev.shape !== 'self') {
          this.playNoise(0.19, this.jitter(1280), 0.26, 'bandpass', 1.3, 0, pan, ev.heavy);
          this.playTone(this.jitter(310), 108, 0.18, 'square', 0.2, 0, pan);
        } else if (ev.spellId === 'arcane_shield' || ev.spellId === 'iron_guard' || ev.spellId === 'radiant_ward') {
          this.playTone(340, 740, 0.26, 'triangle', 0.22, 0, pan, true);
        } else {
          this.playTone(this.jitter(440), this.jitter(680), 0.16, 'triangle', 0.17, 0, pan);
        }
        break;

      case 'telegraph_started':
        if (ev.kind === 'melee') {
          if (this.canPlay('tele_melee', 180)) {
            this.playTone(170, 340, 0.18, 'triangle', ev.isBoss ? 0.18 : 0.11, 0, pan);
          }
        } else if (ev.kind === 'fire_wave' || ev.isBoss) {
          if (this.canPlay('tele_wave', 220)) {
            this.playTone(135, 360, 0.3, 'sine', ev.isBoss ? 0.24 : 0.15, 0, pan, true);
            this.playNoise(0.24, ev.element === 'death' ? 520 : 980, 0.13, 'bandpass', 1.3, 0, pan);
          }
        } else if (ev.kind === 'life_drain' || ev.kind === 'mana_drain') {
          if (this.canPlay('tele_drain', 240)) {
            this.playTone(380, 560, 0.2, 'sine', 0.12, 0, pan);
          }
        }
        break;

      case 'monster_vanished':
        if (this.canPlay('vanish', 180)) {
          this.playNoise(0.22, 1400, 0.2, 'bandpass', 1.1, 0, pan, true);
          this.playTone(460, 140, 0.2, 'sine', 0.14, 0, pan);
        }
        break;

      case 'monster_wave_fired':
        if (this.canPlay('dragon_wave', 170)) {
          if (ev.element === 'death') {
            this.playTone(280, 72, 0.36, 'sawtooth', 0.26, 0, pan, true);
            this.playNoise(0.32, 420, 0.26, 'lowpass', 1.2, 0, pan, true);
          } else if (ev.element === 'earth') {
            this.playNoise(0.34, 680, 0.28, 'bandpass', 1.2, 0, pan, true);
            this.playTone(210, 88, 0.3, 'triangle', 0.22, 0, pan);
          } else {
            this.playNoise(0.36, 540, 0.34, 'bandpass', 1.2, 0, pan, true);
            this.playTone(175, 55, 0.34, 'sawtooth', 0.24, 0, pan, true);
          }
        }
        break;

      case 'ring_swapped':
        if (this.canPlay('ring_swap', 90)) {
          this.playTone(1240, 1860, 0.08, 'triangle', 0.18, 0, 0, true);
          this.playTone(1680, 2240, 0.07, 'sine', 0.14, 0.04, 0, true);
        }
        break;

      case 'waygate_opened':
        this.playTone(392, 587, 0.36, 'sine', 0.22, 0, pan, true);
        this.playTone(587, 880, 0.42, 'triangle', 0.2, 0.12, pan, true);
        break;

      case 'wave_surge':
        this.playTone(146, 110, 0.52, 'sawtooth', 0.26, 0, 0, true);
        this.playTone(220, 165, 0.46, 'triangle', 0.18, 0.09, 0, true);
        break;

      case 'potion_used':
        if (this.canPlay('potion', 110)) {
          this.playTone(this.jitter(360), this.jitter(640), 0.14, 'sine', 0.2, 0, 0);
          this.playTone(this.jitter(520), this.jitter(790), 0.1, 'triangle', 0.1, 0.05, 0);
        }
        break;

      case 'loot_dropped':
        if (ev.isRare && this.canPlay('rare_drop', 180)) {
          this.playTone(1046, 1046, 0.18, 'triangle', 0.22, 0, pan, true);
          this.playTone(1568, 1568, 0.28, 'sine', 0.24, 0.07, pan, true);
          this.playTone(2093, 2093, 0.32, 'sine', 0.16, 0.14, pan, true);
        }
        break;

      case 'loot_collected':
        if (this.canPlay('loot', 55)) {
          if (ev.isRare) {
            this.playTone(784, 1568, 0.24, 'triangle', 0.24, 0, 0, true);
            this.playTone(1175, 1760, 0.22, 'sine', 0.16, 0.06, 0, true);
          } else {
            this.playTone(this.jitter(1120), this.jitter(1420), 0.08, 'triangle', 0.13, 0, 0);
          }
        }
        break;

      case 'cast_failed':
        if (this.canPlay('cast_fail', 240)) {
          this.playTone(145, 95, 0.11, 'square', 0.14, 0, 0);
        }
        break;

      case 'level_up':
        this.playTone(440, 660, 0.18, 'triangle', 0.25, 0, 0, true);
        this.playTone(660, 880, 0.28, 'triangle', 0.28, 0.14, 0, true);
        this.playTone(880, 1175, 0.34, 'sine', 0.2, 0.26, 0, true);
        break;

      case 'boss_spawned':
        this.playTone(130, 98, 0.7, 'sawtooth', 0.34, 0, 0, true);
        this.playTone(110, 75, 0.85, 'sawtooth', 0.32, 0.32, 0, true);
        break;

      case 'boss_phase2':
        this.playTone(165, 58, 0.75, 'sawtooth', 0.34, 0, pan, true);
        this.playTone(220, 82, 0.65, 'square', 0.22, 0.08, pan, true);
        this.playNoise(0.55, 420, 0.32, 'lowpass', 1.2, 0, pan, true);
        break;

      case 'elite_spawned':
        if (this.canPlay('elite_horn', 450)) {
          this.playTone(196, 174, 0.32, 'sawtooth', 0.22, 0, pan, true);
          this.playTone(233, 293, 0.38, 'triangle', 0.2, 0.14, pan, true);
        }
        break;

      case 'boss_pattern_fired':
        if (this.canPlay('boss_pattern', 280)) {
          if (ev.pattern === 'death_ring') {
            this.playTone(220, 98, 0.46, 'sawtooth', 0.28, 0, pan, true);
            this.playTone(330, 147, 0.42, 'triangle', 0.22, 0.08, pan, true);
          } else if (ev.pattern === 'safe_nova') {
            this.playTone(130, 58, 0.55, 'sawtooth', 0.32, 0, pan, true);
            this.playTone(523, 392, 0.32, 'sine', 0.2, 0.08, pan, true);
            this.playNoise(0.32, 620, 0.26, 'lowpass', 1.2, 0, pan, true);
          } else {
            this.playNoise(0.28, 720, 0.28, 'bandpass', 1.1, 0, pan, true);
            this.playTone(174, 82, 0.38, 'sawtooth', 0.26, 0, pan, true);
          }
        }
        break;

      case 'molten_explosion':
        if (this.canPlay('molten_boom', 120)) {
          this.playNoise(0.38, 360, 0.36, 'lowpass', 1.2, 0, pan, true);
          this.playTone(145, 44, 0.34, 'sawtooth', 0.28, 0, pan, true);
        }
        break;

      case 'prop_destroyed':
        if (this.canPlay('barrel_break', 90)) {
          this.playNoise(0.16, 920, 0.26, 'bandpass', 1.2, 0, pan);
          this.playTone(210, 82, 0.13, 'triangle', 0.2, 0, pan);
        }
        break;

      case 'prop_activated':
        if (ev.kind === 'cursed_chest' || ev.kind === 'boss_bell') {
          this.playTone(180, 92, 0.42, 'sawtooth', 0.26, 0, pan, true);
          this.playNoise(0.28, 1200, 0.22, 'bandpass', 1.2, 0, pan, true);
        } else if (ev.kind === 'shrine_fury') {
          this.playNoise(0.26, 780, 0.24, 'bandpass', 1.2, 0, pan, true);
          this.playTone(330, 660, 0.28, 'sawtooth', 0.18, 0, pan, true);
          this.playTone(495, 990, 0.24, 'triangle', 0.16, 0.08, pan, true);
        } else {
          this.playTone(523, 784, 0.22, 'sine', 0.22, 0, pan, true);
          this.playTone(784, 1046, 0.32, 'triangle', 0.2, 0.08, pan, true);
          this.playTone(1046, 1568, 0.34, 'sine', 0.14, 0.16, pan, true);
        }
        break;

      case 'cursed_chest_unlocked':
        this.playTone(523, 659, 0.18, 'triangle', 0.24, 0, pan, true);
        this.playTone(659, 784, 0.22, 'triangle', 0.24, 0.1, pan, true);
        this.playTone(1046, 1568, 0.38, 'sine', 0.26, 0.2, pan, true);
        break;

      case 'tombstone_resolved':
        if (ev.choice === 'consecrate') {
          this.playTone(392, 523, 0.28, 'sine', 0.22, 0, pan, true);
          this.playTone(523, 659, 0.32, 'triangle', 0.2, 0.08, pan, true);
          this.playTone(784, 1046, 0.42, 'sine', 0.22, 0.18, pan, true);
        } else {
          this.playTone(523, 784, 0.22, 'triangle', 0.24, 0, pan, true);
          this.playTone(784, 1175, 0.28, 'sine', 0.2, 0.09, pan, true);
        }
        break;

      case 'keystone_proc':
        if (this.canPlay(`keystone_${ev.keystoneId}`, 140)) {
          this.playTone(this.jitter(640), this.jitter(1180), 0.18, 'triangle', 0.22, 0, pan, true);
          this.playTone(this.jitter(960), this.jitter(1480), 0.16, 'sine', 0.16, 0.04, pan, true);
          this.playNoise(0.14, this.jitter(1800), 0.18, 'bandpass', 1.3, 0, pan);
        }
        break;

      case 'player_died':
        this.playTone(220, 62, 0.65, 'sawtooth', 0.3, 0, 0, true);
        this.playTone(165, 48, 0.8, 'triangle', 0.24, 0.22, 0, true);
        break;
    }
  }
}

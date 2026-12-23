import type { VocationId } from '../data/types';
import type { InputFrame } from '../sim/types';
import type { KeybindPreset } from '../storage/persistence';

export interface HotkeyConfig {
  slots: string[];
  heal: string;
  curePoison: string;
  light: string;
  haste: string;
  hpPotion: string;
  mpPotion: string;
  rune1: string;
  rune2: string;
  rune3: string;
  rune4: string;
  rune5: string;
  quickSwapRing: string;
}

export interface HotkeyLabels {
  slots: string[];
  heal: string;
  curePoison: string;
  light: string;
  haste: string;
  hpPotion: string;
  mpPotion: string;
  rune1: string;
  rune2: string;
  rune3: string;
  rune4: string;
  rune5: string;
  quickSwapRing: string;
}

export const DEFAULT_HOTKEYS: HotkeyConfig = {
  slots: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'],
  heal: 'Space',
  curePoison: 'KeyV',
  light: 'KeyF',
  haste: 'ShiftLeft',
  hpPotion: 'KeyQ',
  mpPotion: 'KeyE',
  rune1: 'KeyZ',
  rune2: 'KeyX',
  rune3: 'KeyC',
  rune4: 'KeyG',
  rune5: 'KeyB',
  quickSwapRing: 'KeyR',
};

export const COMPACT_HOTKEYS: HotkeyConfig = {
  slots: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'KeyQ', 'KeyE', 'KeyR', 'KeyF'],
  heal: 'Space',
  curePoison: 'KeyV',
  light: 'KeyG',
  haste: 'ShiftLeft',
  hpPotion: 'KeyZ',
  mpPotion: 'KeyX',
  rune1: 'Digit6',
  rune2: 'KeyC',
  rune3: 'Digit5',
  rune4: 'Digit7',
  rune5: 'Digit8',
  quickSwapRing: 'KeyB',
};

export function getHotkeysForPreset(preset: KeybindPreset = 'classic'): HotkeyConfig {
  return preset === 'compact' ? COMPACT_HOTKEYS : DEFAULT_HOTKEYS;
}

export function getHotkeyLabelsForPreset(preset: KeybindPreset = 'classic'): HotkeyLabels {
  if (preset === 'compact') {
    return {
      slots: ['1', '2', '3', '4', 'Q', 'E', 'R', 'F'],
      heal: 'SPC',
      curePoison: 'V',
      light: 'G',
      haste: 'SHF',
      hpPotion: 'Z',
      mpPotion: 'X',
      rune1: '6',
      rune2: 'C',
      rune3: '5',
      rune4: '7',
      rune5: '8',
      quickSwapRing: 'B',
    };
  }
  return {
    slots: ['1', '2', '3', '4', '5', '6', '7', '8'],
    heal: 'SPC',
    curePoison: 'V',
    light: 'F',
    haste: 'SHF',
    hpPotion: 'Q',
    mpPotion: 'E',
    rune1: 'Z',
    rune2: 'X',
    rune3: 'C',
    rune4: 'G',
    rune5: 'B',
    quickSwapRing: 'R',
  };
}

export function getVocationActionSlots(vocationId: VocationId): string[] {
  if (vocationId === 'adventurer') {
    return ['adventurer_strike'];
  }
  if (vocationId === 'knight') {
    return [
      'whirlwind_cleave',
      'front_sweep',
      'axe_throw',
      'fierce_cleave',
      'blood_rage',
      'iron_guard',
      'execution_strike',
    ];
  }
  if (vocationId === 'paladin') {
    return [
      'spirit_lance',
      'holy_bolt',
      'sanctuary_nova',
      'piercing_volley',
      'eagle_eye',
      'radiant_ward',
      'judgment_rain',
    ];
  }
  if (vocationId === 'druid') {
    return [
      'frost_shard',
      'briar_spike',
      'frost_wave',
      'briar_wall',
      'terra_wave',
      'arcane_shield',
      'eternal_winter',
      'wrath_of_roots',
    ];
  }
  return [
    'flame_strike',
    'shock_strike',
    'fire_wave',
    'lightning_beam',
    'storm_wave',
    'inferno_nova',
    'sky_tempest',
    'arcane_shield',
  ];
}

export function getSpellHotkeyLabel(
  vocationId: VocationId,
  spellId: string,
  preset: KeybindPreset = 'classic',
): string | null {
  const labels = getHotkeyLabelsForPreset(preset);
  const slots = getVocationActionSlots(vocationId);
  const idx = slots.indexOf(spellId);
  if (idx !== -1) return `[${labels.slots[idx] ?? idx + 1}]`;
  if (
    spellId === 'adventurer_mend' ||
    spellId === 'wound_mend' ||
    spellId === 'divine_mend' ||
    spellId === 'natures_mend' ||
    spellId === 'heal_light' ||
    spellId === 'heal_greater' ||
    spellId === 'heal_full'
  ) {
    return '[SPACE / RMB]';
  }
  if (spellId === 'haste') return '[SHIFT]';
  if (spellId === 'cure_poison') return `[${labels.curePoison}]`;
  if (spellId === 'lantern_light') return `[${labels.light}]`;
  return null;
}

export function getVocationHealSpell(vocationId: VocationId, unlockedSpells: string[]): string {
  if (vocationId === 'adventurer') return 'adventurer_mend';
  if (vocationId === 'knight') return 'wound_mend';
  if (vocationId === 'paladin') return 'divine_mend';
  if (vocationId === 'druid') return 'natures_mend';
  if (unlockedSpells.includes('heal_full')) return 'heal_full';
  if (unlockedSpells.includes('heal_greater')) return 'heal_greater';
  return 'heal_light';
}

export class InputManager {
  /** Expire idle mouse aim after 2.5s of keyboard-only play so laptop players get smart wall auto-aim */
  static readonly IDLE_CURSOR_MS = 2500;
  private keys = new Set<string>();
  private queuedActions: string[] = [];
  private queuedActionAimOverrides: Record<string, { x: number; y: number; manual: boolean }> = {};
  private queuedClickScreen: { x: number; y: number } | null = null;
  private queuedCycleTarget = false;
  private queuedInteractProp = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;
  private virtualAimWorld: { x: number; y: number } | null = null;
  private hasMouseMoved = false;
  private lastMouseMoveAt = 0;
  mouseScreenX = 0;
  mouseScreenY = 0;

  private vocationId: VocationId = 'knight';
  private keybindPreset: KeybindPreset = 'classic';
  private unlockedSpells: string[] = [];
  private inputEnabled = true;
  private canvasEl: HTMLElement | null = null;
  private onPauseToggle?: () => void;

  setKeybindPreset(preset: KeybindPreset): void {
    this.keybindPreset = preset === 'compact' ? 'compact' : 'classic';
  }

  setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.clearInputs();
    }
  }

  setVocation(vocationId: VocationId): void {
    this.vocationId = vocationId;
  }

  clearInputs(): void {
    this.keys.clear();
    this.queuedActions.length = 0;
    this.queuedActionAimOverrides = {};
    this.queuedClickScreen = null;
    this.queuedCycleTarget = false;
    this.queuedInteractProp = false;
    this.virtualMoveX = 0;
    this.virtualMoveY = 0;
    this.virtualAimWorld = null;
  }

  attach(
    canvasEl: HTMLElement,
    vocationId: VocationId,
    onPauseToggle?: () => void,
  ): () => void {
    this.canvasEl = canvasEl;
    this.vocationId = vocationId;
    this.onPauseToggle = onPauseToggle;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') {
        this.onPauseToggle?.();
        return;
      }

      if (!this.inputEnabled) return;

      if (e.code === 'Tab') {
        e.preventDefault();
        this.queuedCycleTarget = true;
        return;
      }

      if (e.code === 'KeyT') {
        e.preventDefault();
        this.queuedInteractProp = true;
        return;
      }

      this.keys.add(e.code);

      const hotkeys = getHotkeysForPreset(this.keybindPreset);
      const slots = getVocationActionSlots(this.vocationId);
      const healId = getVocationHealSpell(this.vocationId, this.unlockedSpells);

      // Combat slots (Classic 1-8 or Compact 1-4 + Q/E/R/F) and F1-F8
      const slotIdx = hotkeys.slots.indexOf(e.code);
      if (slotIdx !== -1 && slots[slotIdx]) {
        e.preventDefault();
        this.queuedActions.push(slots[slotIdx]!);
        return;
      }
      if (e.code.startsWith('F') && e.code.length === 2) {
        const fIdx = Number(e.code.slice(1)) - 1;
        if (fIdx >= 0 && fIdx < slots.length && slots[fIdx]) {
          e.preventDefault();
          this.queuedActions.push(slots[fIdx]!);
          return;
        }
      }

      switch (e.code) {
        case hotkeys.heal:
          e.preventDefault();
          this.queuedActions.push(healId);
          break;
        case hotkeys.curePoison:
          this.queuedActions.push('cure_poison');
          break;
        case hotkeys.light:
          this.queuedActions.push('lantern_light');
          break;
        case hotkeys.haste:
        case 'ShiftRight':
          this.queuedActions.push('haste');
          break;
        case hotkeys.hpPotion:
          this.queuedActions.push('use_hp_potion');
          break;
        case hotkeys.mpPotion:
          this.queuedActions.push('use_mp_potion');
          break;
        case hotkeys.rune1:
          this.queuedActions.push('rune_death');
          break;
        case hotkeys.rune2:
          this.queuedActions.push('rune_fireball');
          break;
        case hotkeys.rune3:
          this.queuedActions.push('rune_barrier');
          break;
        case hotkeys.rune4:
          this.queuedActions.push('rune_frost_nova');
          break;
        case hotkeys.rune5:
          this.queuedActions.push('rune_vitality');
          break;
        case hotkeys.quickSwapRing:
          this.queuedActions.push('quick_swap_ring');
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onBlur = () => {
      this.keys.clear();
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!this.canvasEl) return;
      const rect = this.canvasEl.getBoundingClientRect();
      this.mouseScreenX = e.clientX - rect.left;
      this.mouseScreenY = e.clientY - rect.top;
      this.hasMouseMoved = true;
      this.lastMouseMoveAt = performance.now();
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!this.canvasEl || !this.inputEnabled) return;
      const rect = this.canvasEl.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.mouseScreenX = sx;
      this.mouseScreenY = sy;
      this.hasMouseMoved = true;
      this.lastMouseMoveAt = performance.now();

      if (e.button === 0) {
        this.queuedClickScreen = { x: sx, y: sy };
      } else if (e.button === 2) {
        const healId = getVocationHealSpell(this.vocationId, this.unlockedSpells);
        this.queuedActions.push(healId);
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvasEl.addEventListener('mousemove', onMouseMove);
    canvasEl.addEventListener('mousedown', onMouseDown);
    canvasEl.addEventListener('contextmenu', onContextMenu);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvasEl.removeEventListener('mousemove', onMouseMove);
      canvasEl.removeEventListener('mousedown', onMouseDown);
      canvasEl.removeEventListener('contextmenu', onContextMenu);
      this.keys.clear();
    };
  }

  setUnlockedSpells(spells: string[]): void {
    this.unlockedSpells = spells;
  }

  setVirtualMove(mx: number, my: number): void {
    this.virtualMoveX = mx;
    this.virtualMoveY = my;
  }

  setVirtualAimWorld(aim: { x: number; y: number } | null): void {
    this.virtualAimWorld = aim;
  }

  triggerCycleTarget(): void {
    if (!this.inputEnabled) return;
    this.queuedCycleTarget = true;
  }

  triggerTapLockScreen(sx: number, sy: number): void {
    if (!this.inputEnabled) return;
    this.queuedClickScreen = { x: sx, y: sy };
  }

  triggerAction(
    actionId: string,
    overrideAimWorld?: { x: number; y: number; manual: boolean },
  ): void {
    if (!this.inputEnabled) return;
    this.queuedActions.push(actionId);
    if (overrideAimWorld) {
      this.queuedActionAimOverrides[actionId] = overrideAimWorld;
    }
  }

  /** Record mouse cursor activity explicitly (useful for tests or external pointer hooks) */
  recordMouseActivity(sx: number, sy: number, now = performance.now()): void {
    this.mouseScreenX = sx;
    this.mouseScreenY = sy;
    this.hasMouseMoved = true;
    this.lastMouseMoveAt = now;
  }

  /** True when the mouse cursor was actively moved recently; false during keyboard-only laptop play */
  isMouseAimActive(now = performance.now()): boolean {
    return this.hasMouseMoved && now - this.lastMouseMoveAt <= InputManager.IDLE_CURSOR_MS;
  }

  sampleInput(
    screenToWorld: (sx: number, sy: number) => { x: number; y: number },
    fallbackAimWorld?: { x: number; y: number },
    now = performance.now(),
  ): InputFrame {
    let moveX = this.virtualMoveX;
    let moveY = this.virtualMoveY;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const aim = this.virtualAimWorld
      ? this.virtualAimWorld
      : this.isMouseAimActive(now)
        ? screenToWorld(this.mouseScreenX, this.mouseScreenY)
        : (fallbackAimWorld ?? screenToWorld(this.mouseScreenX, this.mouseScreenY));

    const actions = this.queuedActions.length > 0 ? this.queuedActions.splice(0) : [];
    const actionAimOverrides =
      Object.keys(this.queuedActionAimOverrides).length > 0
        ? { ...this.queuedActionAimOverrides }
        : undefined;
    this.queuedActionAimOverrides = {};

    const clickTarget = this.queuedClickScreen
      ? screenToWorld(this.queuedClickScreen.x, this.queuedClickScreen.y)
      : undefined;
    this.queuedClickScreen = null;

    const cycleTarget = this.queuedCycleTarget;
    this.queuedCycleTarget = false;

    const interactProp = this.queuedInteractProp;
    this.queuedInteractProp = false;

    return {
      moveX,
      moveY,
      aimWorldX: aim.x,
      aimWorldY: aim.y,
      actions,
      clickTarget,
      cycleTarget: cycleTarget || undefined,
      interactProp: interactProp || undefined,
      manualAimOverride: this.virtualAimWorld !== null || undefined,
      mouseAimActive: this.isMouseAimActive(now) || undefined,
      actionAimOverrides,
    };
  }
}

import type { VocationId } from '../data/types';
import type { InputFrame } from '../sim/types';

export interface HotkeyConfig {
  slot1: string;
  slot2: string;
  slot3: string;
  slot4: string;
  slot5: string;
  slot6: string;
  heal: string;
  hpPotion: string;
  mpPotion: string;
  rune1: string;
  rune2: string;
  rune3: string;
  quickSwapRing: string;
}

export const DEFAULT_HOTKEYS: HotkeyConfig = {
  slot1: 'Digit1',
  slot2: 'Digit2',
  slot3: 'Digit3',
  slot4: 'Digit4',
  slot5: 'Digit5',
  slot6: 'Digit6',
  heal: 'Space',
  hpPotion: 'KeyQ',
  mpPotion: 'KeyE',
  rune1: 'KeyZ',
  rune2: 'KeyX',
  rune3: 'KeyC',
  quickSwapRing: 'KeyR',
};

export function getVocationActionSlots(vocationId: VocationId): string[] {
  if (vocationId === 'knight') {
    return ['exori', 'exori_hur', 'exori_gran', 'utito_tempo', 'utani_hur', 'utevo_lux'];
  }
  return ['exevo_flam_hur', 'exevo_vis_lux', 'exevo_gran_mas_vis', 'utamo_vita', 'utani_hur', 'utevo_lux'];
}

export function getVocationHealSpell(vocationId: VocationId, unlockedSpells: string[]): string {
  if (vocationId === 'knight') return 'exura_ico';
  if (unlockedSpells.includes('exura_vita')) return 'exura_vita';
  return 'exura';
}

export class InputManager {
  private keys = new Set<string>();
  private queuedActions: string[] = [];
  private queuedClickScreen: { x: number; y: number } | null = null;
  mouseScreenX = 0;
  mouseScreenY = 0;

  private vocationId: VocationId = 'knight';
  private unlockedSpells: string[] = [];
  private canvasEl: HTMLElement | null = null;
  private onPauseToggle?: () => void;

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

      this.keys.add(e.code);

      const slots = getVocationActionSlots(this.vocationId);
      const healId = getVocationHealSpell(this.vocationId, this.unlockedSpells);

      switch (e.code) {
        case DEFAULT_HOTKEYS.slot1:
        case 'F1':
          e.preventDefault();
          if (slots[0]) this.queuedActions.push(slots[0]);
          break;
        case DEFAULT_HOTKEYS.slot2:
        case 'F2':
          e.preventDefault();
          if (slots[1]) this.queuedActions.push(slots[1]);
          break;
        case DEFAULT_HOTKEYS.slot3:
        case 'F3':
          e.preventDefault();
          if (slots[2]) this.queuedActions.push(slots[2]);
          break;
        case DEFAULT_HOTKEYS.slot4:
        case 'F4':
          e.preventDefault();
          if (slots[3]) this.queuedActions.push(slots[3]);
          break;
        case DEFAULT_HOTKEYS.slot5:
        case 'F5':
          e.preventDefault();
          if (slots[4]) this.queuedActions.push(slots[4]);
          break;
        case DEFAULT_HOTKEYS.slot6:
        case 'F6':
          e.preventDefault();
          if (slots[5]) this.queuedActions.push(slots[5]);
          break;
        case DEFAULT_HOTKEYS.heal:
          e.preventDefault();
          this.queuedActions.push(healId);
          break;
        case DEFAULT_HOTKEYS.hpPotion:
          this.queuedActions.push('use_hp_potion');
          break;
        case DEFAULT_HOTKEYS.mpPotion:
          this.queuedActions.push('use_mp_potion');
          break;
        case DEFAULT_HOTKEYS.rune1:
          this.queuedActions.push('rune_sd');
          break;
        case DEFAULT_HOTKEYS.rune2:
          this.queuedActions.push('rune_gfb');
          break;
        case DEFAULT_HOTKEYS.rune3:
          this.queuedActions.push('rune_mwall');
          break;
        case DEFAULT_HOTKEYS.quickSwapRing:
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
    };

    const onMouseDown = (e: MouseEvent) => {
      if (!this.canvasEl) return;
      const rect = this.canvasEl.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      this.mouseScreenX = sx;
      this.mouseScreenY = sy;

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

  triggerAction(actionId: string): void {
    this.queuedActions.push(actionId);
  }

  sampleInput(screenToWorld: (sx: number, sy: number) => { x: number; y: number }): InputFrame {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const aim = screenToWorld(this.mouseScreenX, this.mouseScreenY);
    const actions = this.queuedActions.length > 0 ? this.queuedActions.splice(0) : [];
    const clickTarget = this.queuedClickScreen
      ? screenToWorld(this.queuedClickScreen.x, this.queuedClickScreen.y)
      : undefined;
    this.queuedClickScreen = null;

    return {
      moveX,
      moveY,
      aimWorldX: aim.x,
      aimWorldY: aim.y,
      actions,
      clickTarget,
    };
  }
}

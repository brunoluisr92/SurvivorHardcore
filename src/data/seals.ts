import type { AbyssalSealDef, AbyssalSealId } from './types';

export const ABYSSAL_SEALS: Record<AbyssalSealId, AbyssalSealDef> = {
  tight_box: {
    id: 'tight_box',
    name: 'Seal of the Tight Box',
    shortLabel: 'TIGHT BOX',
    accentColor: '#ef4444',
    penalty: '-1 Max Shield Targets (min 1) & +15% monster projectile speed',
    twist: 'Pure diagonal positioning — watch both flankers and ranged bolts',
    goldBonus: 0.5,
    xpBonus: 0.25,
    rareLootBonus: 0.25,
  },
  arcane_drought: {
    id: 'arcane_drought',
    name: 'Seal of Arcane Drought',
    shortLabel: 'ARCANE DROUGHT',
    accentColor: '#38bdf8',
    penalty: 'Zero Mana Potion drops inside the dungeon',
    twist: 'Every monster kill siphons +12 Mana immediately',
    goldBonus: 0.4,
    xpBonus: 0.2,
    rareLootBonus: 0.2,
  },
  pitch_black: {
    id: 'pitch_black',
    name: 'Seal of Pitch Black',
    shortLabel: 'PITCH BLACK',
    accentColor: '#a855f7',
    penalty: 'Deep cathedral darkness shrouds the chamber',
    twist: 'Radiant Lantern [F] grants +12% Crit Chance while lit',
    goldBonus: 0.45,
    xpBonus: 0.25,
    rareLootBonus: 0.25,
  },
  blood_moon: {
    id: 'blood_moon',
    name: 'Seal of the Blood Moon',
    shortLabel: 'BLOOD MOON',
    accentColor: '#f97316',
    penalty: '2× Elite Champion spawns & +10% Elite movement speed',
    twist: 'High-octane Elite hunts packed with guaranteed Runes & Relics',
    goldBonus: 0.6,
    xpBonus: 0.35,
    rareLootBonus: 0.35,
  },
};

export const ABYSSAL_SEAL_LIST: AbyssalSealDef[] = [
  ABYSSAL_SEALS.tight_box,
  ABYSSAL_SEALS.arcane_drought,
  ABYSSAL_SEALS.pitch_black,
  ABYSSAL_SEALS.blood_moon,
];

export const MAX_ACTIVE_SEALS = 3;

export interface SealModifiers {
  goldMult: number;
  xpMult: number;
  rareLootMult: number;
  eliteRateMult: number;
  eliteSpeedBonus: number;
  darknessBonus: number;
  maxShieldDelta: number;
  monsterProjSpeedMult: number;
  manaOnKill: number;
  blockManaPotDrops: boolean;
  lanternCritBonus: number;
}

export function sanitizeSeals(seals: AbyssalSealId[] | undefined): AbyssalSealId[] {
  if (!seals || seals.length === 0) return [];
  const unique: AbyssalSealId[] = [];
  for (const id of seals) {
    if (id in ABYSSAL_SEALS && !unique.includes(id)) {
      unique.push(id);
      if (unique.length >= MAX_ACTIVE_SEALS) break;
    }
  }
  return unique;
}

export function computeSealModifiers(seals: AbyssalSealId[]): SealModifiers {
  let goldBonus = 0;
  let xpBonus = 0;
  let rareLootBonus = 0;
  let eliteRateMult = 1.0;
  let eliteSpeedBonus = 0;
  let darknessBonus = 0;
  let maxShieldDelta = 0;
  let monsterProjSpeedMult = 1.0;
  let manaOnKill = 0;
  let blockManaPotDrops = false;
  let lanternCritBonus = 0;

  for (const id of sanitizeSeals(seals)) {
    const def = ABYSSAL_SEALS[id];
    goldBonus += def.goldBonus;
    xpBonus += def.xpBonus;
    rareLootBonus += def.rareLootBonus;

    if (id === 'tight_box') {
      maxShieldDelta -= 1;
      monsterProjSpeedMult *= 1.15;
    } else if (id === 'arcane_drought') {
      blockManaPotDrops = true;
      manaOnKill += 12;
    } else if (id === 'pitch_black') {
      darknessBonus += 0.24;
      lanternCritBonus += 0.12;
    } else if (id === 'blood_moon') {
      eliteRateMult *= 2.0;
      eliteSpeedBonus += 0.1;
    }
  }

  return {
    goldMult: 1 + goldBonus,
    xpMult: 1 + xpBonus,
    rareLootMult: 1 + rareLootBonus,
    eliteRateMult,
    eliteSpeedBonus,
    darknessBonus,
    maxShieldDelta,
    monsterProjSpeedMult,
    manaOnKill,
    blockManaPotDrops,
    lanternCritBonus,
  };
}

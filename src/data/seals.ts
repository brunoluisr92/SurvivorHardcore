import type { AbyssalSealDef, AbyssalSealId } from './types';

/**
 * Milestone 6.0B: 5 Redesigned Lethal Cursed Seals (PoE Maps × Hades Pact of Punishment).
 * Pure mechanical danger escalators with ZERO hidden player buffs — stack up to 5
 * for steep Unique, Boss Key, and Gold drop multipliers.
 */
export const ABYSSAL_SEALS: Record<AbyssalSealId, AbyssalSealDef> = {
  seal_hunter: {
    id: 'seal_hunter',
    name: 'Seal of the Hunter',
    shortLabel: 'THE HUNTER',
    accentColor: '#ef4444',
    penalty: '+18% monster movement speed & full 80% predictive lead-aim projectiles',
    twist: 'Pure footwork & pillar cover — lazy circular kiting is lethal',
    goldBonus: 0.35,
    xpBonus: 0.25,
    rareLootBonus: 0.35,
  },
  seal_backspawn: {
    id: 'seal_backspawn',
    name: 'Seal of Backspawn',
    shortLabel: 'BACKSPAWN',
    accentColor: '#f97316',
    penalty: 'Every 25s, a flanking Punisher pack ambushes directly behind your movement vector',
    twist: 'Classic Tibia dungeon pressure — never assume your rear corridor is clear',
    goldBonus: 0.4,
    xpBonus: 0.3,
    rareLootBonus: 0.4,
  },
  seal_siphoned_blood: {
    id: 'seal_siphoned_blood',
    name: 'Seal of Siphoned Blood',
    shortLabel: 'SIPHONED BLOOD',
    accentColor: '#e11d48',
    penalty: '-45% Healing & Arcane Barrier cap; potions only refill via Elite Champion kills',
    twist: 'Blood-for-blood aggression — hunt Elites to stay alive',
    goldBonus: 0.45,
    xpBonus: 0.35,
    rareLootBonus: 0.45,
  },
  seal_enraged_sovereign: {
    id: 'seal_enraged_sovereign',
    name: 'Seal of the Enraged Sovereign',
    shortLabel: 'ENRAGED BOSS',
    accentColor: '#d97706',
    penalty: 'Raid Bosses gain +40% HP, enter Phase II at 65% HP & summon Elite bodyguards',
    twist: 'True pinnacle boss endurance — huge Boss Key & Unique payouts',
    goldBonus: 0.5,
    xpBonus: 0.4,
    rareLootBonus: 0.5,
  },
  seal_closing_dark: {
    id: 'seal_closing_dark',
    name: 'Seal of the Closing Dark',
    shortLabel: 'CLOSING DARK',
    accentColor: '#a855f7',
    penalty: 'Vision shrouds 35% darker & Waygate extraction time doubles (5s → 9s) under surge',
    twist: 'Claustrophobic torchlight survival — bring Radiant Lantern [F] & nerves of steel',
    goldBonus: 0.55,
    xpBonus: 0.45,
    rareLootBonus: 0.55,
  },
};

export const ABYSSAL_SEAL_LIST: AbyssalSealDef[] = [
  ABYSSAL_SEALS.seal_hunter,
  ABYSSAL_SEALS.seal_backspawn,
  ABYSSAL_SEALS.seal_siphoned_blood,
  ABYSSAL_SEALS.seal_enraged_sovereign,
  ABYSSAL_SEALS.seal_closing_dark,
];

export const MAX_ACTIVE_SEALS = 5;

const LEGACY_SEAL_MAP: Record<string, AbyssalSealId> = {
  tight_box: 'seal_hunter',
  arcane_drought: 'seal_siphoned_blood',
  pitch_black: 'seal_closing_dark',
  blood_moon: 'seal_backspawn',
};

export interface SealModifiers {
  goldMult: number;
  xpMult: number;
  rareLootMult: number;
  keyDropBonus: number;
  monsterSpeedBonus: number;
  leadAimFloor: number;
  backspawnInterval: number;
  healAndBarrierMult: number;
  blockRegularPotDrops: boolean;
  bossHpMult: number;
  bossPhase2Threshold: number;
  bossEliteGuard: boolean;
  darknessBonus: number;
  waygateDuration: number;
  // Backwards-compatible derived fields referenced by renderer/sim
  eliteRateMult: number;
  eliteSpeedBonus: number;
  maxShieldDelta: number;
  monsterProjSpeedMult: number;
  manaOnKill: number;
  blockManaPotDrops: boolean;
  lanternCritBonus: number;
}

export function sanitizeSeals(seals: readonly string[] | undefined): AbyssalSealId[] {
  if (!seals || seals.length === 0) return [];
  const unique: AbyssalSealId[] = [];
  for (const raw of seals) {
    const mapped = (raw in ABYSSAL_SEALS ? raw : LEGACY_SEAL_MAP[raw]) as AbyssalSealId | undefined;
    if (mapped && !unique.includes(mapped)) {
      unique.push(mapped);
      if (unique.length >= MAX_ACTIVE_SEALS) break;
    }
  }
  return unique;
}

export function computeSealModifiers(seals: readonly string[]): SealModifiers {
  let goldBonus = 0;
  let xpBonus = 0;
  let rareLootBonus = 0;
  let keyDropBonus = 0;
  let monsterSpeedBonus = 0;
  let leadAimFloor = 0;
  let backspawnInterval = 0;
  let healAndBarrierMult = 1.0;
  let blockRegularPotDrops = false;
  let bossHpMult = 1.0;
  let bossPhase2Threshold = 0.5;
  let bossEliteGuard = false;
  let darknessBonus = 0;
  let waygateDuration = 5.0;
  let monsterProjSpeedMult = 1.0;

  for (const id of sanitizeSeals(seals)) {
    const def = ABYSSAL_SEALS[id];
    goldBonus += def.goldBonus;
    xpBonus += def.xpBonus;
    rareLootBonus += def.rareLootBonus;
    keyDropBonus += 0.14;

    if (id === 'seal_hunter') {
      monsterSpeedBonus += 0.18;
      leadAimFloor = Math.max(leadAimFloor, 0.8);
      monsterProjSpeedMult *= 1.18;
    } else if (id === 'seal_backspawn') {
      backspawnInterval = 25;
    } else if (id === 'seal_siphoned_blood') {
      healAndBarrierMult *= 0.55;
      blockRegularPotDrops = true;
    } else if (id === 'seal_enraged_sovereign') {
      bossHpMult *= 1.4;
      bossPhase2Threshold = 0.65;
      bossEliteGuard = true;
    } else if (id === 'seal_closing_dark') {
      darknessBonus += 0.28;
      waygateDuration = 9.0;
    }
  }

  return {
    goldMult: 1 + goldBonus,
    xpMult: 1 + xpBonus,
    rareLootMult: 1 + rareLootBonus,
    keyDropBonus,
    monsterSpeedBonus,
    leadAimFloor,
    backspawnInterval,
    healAndBarrierMult,
    blockRegularPotDrops,
    bossHpMult,
    bossPhase2Threshold,
    bossEliteGuard,
    darknessBonus,
    waygateDuration,
    eliteRateMult: backspawnInterval > 0 ? 1.35 : 1.0,
    eliteSpeedBonus: monsterSpeedBonus,
    maxShieldDelta: 0,
    monsterProjSpeedMult,
    manaOnKill: 0,
    blockManaPotDrops: blockRegularPotDrops,
    lanternCritBonus: 0,
  };
}

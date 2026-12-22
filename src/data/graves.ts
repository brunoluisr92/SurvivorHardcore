import type { VocationId } from './types';

export interface FallenHeroGrave {
  id: string;
  heroName: string;
  level: number;
  vocationId: VocationId;
  floorNumber: number;
  killerId: string;
  killerName: string;
  droppedItemId: string;
  goldValue: number;
  isRemotePlayer?: boolean;
  createdAt: number;
}

export interface KarmaTierInfo {
  minKarma: number;
  title: string;
  color: string;
  hasSanctuaryHalo: boolean;
  shrineHealBonusPct: number;
  nextThreshold: number | null;
}

export const KARMA_TIERS: KarmaTierInfo[] = [
  {
    minKarma: 15,
    title: 'Saint of Ashgate',
    color: '#fef08a',
    hasSanctuaryHalo: true,
    shrineHealBonusPct: 0.05,
    nextThreshold: null,
  },
  {
    minKarma: 5,
    title: 'Soul Warden',
    color: '#facc15',
    hasSanctuaryHalo: true,
    shrineHealBonusPct: 0,
    nextThreshold: 15,
  },
  {
    minKarma: 1,
    title: 'Gravekeeper',
    color: '#93c5fd',
    hasSanctuaryHalo: false,
    shrineHealBonusPct: 0,
    nextThreshold: 5,
  },
];

export function getKarmaTier(karma: number): KarmaTierInfo | null {
  for (const tier of KARMA_TIERS) {
    if (karma >= tier.minKarma) return tier;
  }
  return null;
}

export function getNextKarmaThreshold(karma: number): number | null {
  if (karma < 1) return 1;
  if (karma < 5) return 5;
  if (karma < 15) return 15;
  return null;
}

/**
 * Maps a run-end killer label to a valid monster ID for the Tombstone's Enraged Guardian.
 * Boss kills spawn an enraged signature lieutenant so the Tombstone stays intense without double-spawning a Raid Boss.
 */
export function resolveKillerMonsterId(killerName: string, floorNumber: number): string {
  const lower = (killerName || '').toLowerCase();
  const direct: Array<[string, string]> = [
    ['cinderlord', 'dragon'],
    ['arch-lich', 'necromancer'],
    ['pyre wyrm', 'magma_elemental'],
    ['abyssal overlord', 'shadow_warlock'],
    ['minotaur', 'minotaur_archer'],
    ['giant spider', 'giant_spider'],
    ['poison spider', 'poison_spider'],
    ['carrion wyrm', 'carrion_wyrm'],
    ['dread eye', 'dread_eye'],
    ['magma', 'magma_elemental'],
    ['wyvern', 'venom_wyvern'],
    ['warlock', 'shadow_warlock'],
    ['hellhound', 'hellhound'],
    ['necromancer', 'necromancer'],
    ['vampire', 'vampire'],
    ['banshee', 'banshee'],
    ['cyclops', 'cyclops'],
    ['skeleton', 'skeleton'],
    ['dragon', 'dragon'],
  ];
  for (const [needle, id] of direct) {
    if (lower.includes(needle)) return id;
  }
  if (floorNumber >= 4) return 'shadow_warlock';
  if (floorNumber === 3) return 'magma_elemental';
  if (floorNumber === 2) return 'vampire';
  return 'cyclops';
}

/** Atmospheric fallback Fallen Legends when no local or online player graves exist yet on a floor */
export const ASHGATE_LEGEND_GRAVES: FallenHeroGrave[] = [
  {
    id: 'legend_f1_gareth',
    heroName: 'Sir Gareth',
    level: 11,
    vocationId: 'knight',
    floorNumber: 1,
    killerId: 'cyclops',
    killerName: 'Cyclops',
    droppedItemId: 'serpent_sword',
    goldValue: 110,
    createdAt: 0,
  },
  {
    id: 'legend_f1_lyra',
    heroName: 'Lyra Ember',
    level: 9,
    vocationId: 'sorcerer',
    floorNumber: 1,
    killerId: 'minotaur_archer',
    killerName: 'Minotaur Archer',
    droppedItemId: 'wand_of_inferno',
    goldValue: 95,
    createdAt: 0,
  },
  {
    id: 'legend_f2_kaelen',
    heroName: 'Kaelen Swift',
    level: 15,
    vocationId: 'paladin',
    floorNumber: 2,
    killerId: 'vampire',
    killerName: 'Vampire',
    droppedItemId: 'boots_of_haste',
    goldValue: 165,
    createdAt: 0,
  },
  {
    id: 'legend_f2_sylva',
    heroName: 'Sylva Frost',
    level: 14,
    vocationId: 'druid',
    floorNumber: 2,
    killerId: 'necromancer',
    killerName: 'Necromancer',
    droppedItemId: 'vampire_shield',
    goldValue: 150,
    createdAt: 0,
  },
  {
    id: 'legend_f3_orin',
    heroName: 'Thane Orin',
    level: 18,
    vocationId: 'knight',
    floorNumber: 3,
    killerId: 'dragon',
    killerName: "Dragon's Fire Wave",
    droppedItemId: 'fire_sword',
    goldValue: 220,
    createdAt: 0,
  },
  {
    id: 'legend_f3_vespera',
    heroName: 'Vespera Night',
    level: 19,
    vocationId: 'sorcerer',
    floorNumber: 3,
    killerId: 'magma_elemental',
    killerName: 'Magma Elemental',
    droppedItemId: 'dragon_scale_mail',
    goldValue: 240,
    createdAt: 0,
  },
  {
    id: 'legend_f4_aldous',
    heroName: 'Aldous Iron',
    level: 23,
    vocationId: 'knight',
    floorNumber: 4,
    killerId: 'hellhound',
    killerName: 'Hellhound',
    droppedItemId: 'abyssal_blade',
    goldValue: 310,
    createdAt: 0,
  },
  {
    id: 'legend_f4_mirella',
    heroName: 'Mirella Dawn',
    level: 22,
    vocationId: 'paladin',
    floorNumber: 4,
    killerId: 'shadow_warlock',
    killerName: 'Shadow Warlock',
    droppedItemId: 'infernal_arbalest',
    goldValue: 300,
    createdAt: 0,
  },
];

export function pickGraveForFloor(
  floorNumber: number,
  playerGraves: FallenHeroGrave[],
  pickIndex: (len: number) => number,
): FallenHeroGrave {
  const cappedFloor = Math.max(1, Math.min(4, floorNumber));
  const matchingPlayer = playerGraves.filter((g) => g.floorNumber === cappedFloor);
  if (matchingPlayer.length > 0) {
    return matchingPlayer[pickIndex(matchingPlayer.length)]!;
  }
  const legends = ASHGATE_LEGEND_GRAVES.filter((g) => g.floorNumber === cappedFloor);
  if (legends.length > 0) {
    return legends[pickIndex(legends.length)]!;
  }
  return ASHGATE_LEGEND_GRAVES[0]!;
}

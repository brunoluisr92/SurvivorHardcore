import { getMonsterDef } from './monsters';
import type { VocationId } from './types';

export interface BestiaryThresholds {
  scout: number;
  hunter: number;
  master: number;
}

export interface SanctuaryTitleDef {
  id: string;
  label: string;
  color: string;
  requirement: string;
  isUnlocked: (ctx: {
    bestiaryKills: Record<string, number>;
    discoveredRelics: string[];
    promotedVocations: VocationId[];
    unlockedMaxFloor: number;
  }) => boolean;
}

export function getBestiaryThresholds(monsterId: string): BestiaryThresholds {
  const def = getMonsterDef(monsterId);
  if (def.isBoss) return { scout: 1, hunter: 2, master: 4 };
  if (def.tier === 1) return { scout: 10, hunter: 35, master: 85 };
  if (def.tier === 2) return { scout: 8, hunter: 25, master: 60 };
  if (def.tier === 3) return { scout: 5, hunter: 18, master: 45 };
  return { scout: 4, hunter: 12, master: 30 };
}

export function getBestiaryTier(monsterId: string, kills: number): 0 | 1 | 2 | 3 {
  const t = getBestiaryThresholds(monsterId);
  if (kills >= t.master) return 3;
  if (kills >= t.hunter) return 2;
  if (kills >= t.scout) return 1;
  return 0;
}

/** Permanent Tibia-style Bestiary Charm damage bonus: Tier II +5%, Tier III +10% */
export function getBestiaryDamageMult(monsterId: string, kills: number): number {
  const tier = getBestiaryTier(monsterId, kills);
  if (tier >= 3) return 1.1;
  if (tier >= 2) return 1.05;
  return 1.0;
}

/** Permanent Tier III Master Bestiary Charm bonus: +15% rare/epic/legendary loot drop chance */
export function getBestiaryRareLootMult(monsterId: string, kills: number): number {
  return getBestiaryTier(monsterId, kills) >= 3 ? 1.15 : 1.0;
}

export const BESTIARY_FLOORS: Array<{ floor: number; title: string; monsterIds: string[] }> = [
  {
    floor: 1,
    title: 'Floor -1 • Sewers & Catacombs',
    monsterIds: [
      'rat',
      'carrion_wyrm',
      'poison_spider',
      'skeleton',
      'minotaur_archer',
      'cyclops',
      'dread_eye',
      'giant_spider',
      'dragon',
      'cinderlord',
    ],
  },
  {
    floor: 2,
    title: 'Floor -2 • Cursed Necropolis',
    monsterIds: ['vampire', 'necromancer', 'banshee', 'arch_lich'],
  },
  {
    floor: 3,
    title: 'Floor -3 • Obsidian Caldera',
    monsterIds: ['magma_elemental', 'venom_wyvern', 'pyre_wyrm'],
  },
  {
    floor: 4,
    title: 'Floor -4 • Abyssal Sanctum',
    monsterIds: ['hellhound', 'shadow_warlock', 'abyssal_overlord'],
  },
];

export const ALL_BESTIARY_IDS: string[] = BESTIARY_FLOORS.flatMap((f) => f.monsterIds);

export const CODEX_RELIC_IDS: string[] = [
  'serpent_sword',
  'fire_sword',
  'abyssal_blade',
  'wand_of_inferno',
  'scepter_of_storms',
  'elven_crossbow',
  'infernal_arbalest',
  'glacial_rod',
  'frostspire_rod',
  'dragon_shield',
  'vampire_shield',
  'aegis_greatshield',
  'knight_armor',
  'dragon_scale_mail',
  'runed_plate_armor',
  'boots_of_haste',
  'whispering_boots',
  'time_ring',
  'might_ring',
  'energy_ring',
  'dwarven_ring',
  'stealth_ring',
  'amulet_of_loss',
];

export const SANCTUARY_TITLES: SanctuaryTitleDef[] = [
  {
    id: '',
    label: 'No Title',
    color: '#9c92aa',
    requirement: 'Default',
    isUnlocked: () => true,
  },
  {
    id: 'Dragonslayer',
    label: 'Dragonslayer',
    color: '#f97316',
    requirement: 'Slay Cinderlord (or 10 Dragons)',
    isUnlocked: ({ bestiaryKills }) =>
      (bestiaryKills['cinderlord'] ?? 0) >= 1 || (bestiaryKills['dragon'] ?? 0) >= 10,
  },
  {
    id: 'Lichbane',
    label: 'Lichbane',
    color: '#c084fc',
    requirement: 'Slay Arch-Lich Malakor on Floor -2',
    isUnlocked: ({ bestiaryKills }) => (bestiaryKills['arch_lich'] ?? 0) >= 1,
  },
  {
    id: 'Pyrebreaker',
    label: 'Pyrebreaker',
    color: '#ef4444',
    requirement: 'Slay Pyre Wyrm Ignis on Floor -3',
    isUnlocked: ({ bestiaryKills }) => (bestiaryKills['pyre_wyrm'] ?? 0) >= 1,
  },
  {
    id: 'Abyss Conqueror',
    label: 'Abyss Conqueror',
    color: '#f0c75e',
    requirement: 'Slay the Abyssal Overlord on Floor -4',
    isUnlocked: ({ bestiaryKills }) => (bestiaryKills['abyssal_overlord'] ?? 0) >= 1,
  },
  {
    id: 'Ascended',
    label: 'Ascended',
    color: '#fef08a',
    requirement: 'Permanently promote any Vocation',
    isUnlocked: ({ promotedVocations }) => promotedVocations.length > 0,
  },
  {
    id: 'Relic Hunter',
    label: 'Relic Hunter',
    color: '#60a5fa',
    requirement: 'Discover 6+ Rare/Epic/Legendary Relics',
    isUnlocked: ({ discoveredRelics }) => discoveredRelics.length >= 6,
  },
  {
    id: 'Grand Bestiarist',
    label: 'Grand Bestiarist',
    color: '#4ade80',
    requirement: 'Reach Master (Tier III) on 3+ Monster Species',
    isUnlocked: ({ bestiaryKills }) =>
      ALL_BESTIARY_IDS.filter((id) => getBestiaryTier(id, bestiaryKills[id] ?? 0) >= 3).length >= 3,
  },
];

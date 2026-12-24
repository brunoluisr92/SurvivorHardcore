import { getItemDef } from './items';
import type { CraftingOrbId } from './affixes';
import type { ItemDef } from './types';
import type { InventoryStack } from '../sim/types';

export type ImbuementSlot = 'weapon' | 'armor' | 'offhand';
export type ImbuementTier = 1 | 2 | 3;

export type ImbuementId =
  | 'vampiric_leech'
  | 'arcane_siphon'
  | 'critical_precision'
  | 'elemental_ward'
  | 'swift_stride'
  | 'iron_bulwark'
  | 'spellweaver_focus';

export interface ActiveImbuement {
  id: ImbuementId;
  tier: ImbuementTier;
}

export interface ForgeState {
  abyssalDust: number;
  bossEmbers: number;
  chaosOrbs?: number;
  exaltOrbs?: number;
  corruptionOrbs?: number;
  activeImbuements: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  totalSalvaged: number;
}

export const CHAOS_CRAFT_GOLD = 300;
export const CHAOS_CRAFT_DUST = 25;
export const EXALT_CRAFT_EMBERS = 1;
export const EXALT_CRAFT_DUST = 60;

export interface CraftingOrbDef {
  id: CraftingOrbId;
  name: string;
  shortLabel: string;
  colorHex: string;
  iconPath: string;
  description: string;
  dropSource: string;
}

export const CRAFTING_ORBS: Record<CraftingOrbId, CraftingOrbDef> = {
  chaos_orb: {
    id: 'chaos_orb',
    name: 'Chaos Reforge Orb',
    shortLabel: 'CHAOS ORB',
    colorHex: '#f59e0b',
    iconPath: 'assets/items/orb_chaos.png',
    description: 'Re-rolls all Prefixes & Suffixes on a non-corrupted item using its Item Level.',
    dropSource: 'Elites, Strongboxes, Bosses — or Forge for 300 gp + 25 Dust',
  },
  exalt_orb: {
    id: 'exalt_orb',
    name: 'Exalted Ember Slam',
    shortLabel: 'EXALT SLAM',
    colorHex: '#fef08a',
    iconPath: 'assets/items/orb_exalt.png',
    description: 'Adds +1 high-tier Prefix or Suffix to any non-corrupted item with fewer than 4 affixes.',
    dropSource: 'Floor -3+ Bosses, Elites & Strongboxes — or Forge for 1 Ember + 60 Dust',
  },
  corruption_orb: {
    id: 'corruption_orb',
    name: 'Abyssal Corruption Orb',
    shortLabel: 'CORRUPTION',
    colorHex: '#ef4444',
    iconPath: 'assets/items/orb_corruption.png',
    description: 'Irreversible 1-time gamble: 40% Massive Corrupted Implicit • 25% Tier S+ (+35%) • 20% Lock • 15% Brick-Warp.',
    dropSource: 'Terrorized Bosses, Endless Depth -5+ Bosses, Greed Altar & Pinnacles',
  },
};

export const CRAFTING_ORB_LIST: CraftingOrbDef[] = [
  CRAFTING_ORBS.chaos_orb,
  CRAFTING_ORBS.exalt_orb,
  CRAFTING_ORBS.corruption_orb,
];

export interface ImbuementTierCost {
  tier: ImbuementTier;
  roman: 'I' | 'II' | 'III';
  gold: number;
  dust: number;
  embers: number;
  minUnlockedFloor: number;
}

export const IMBUEMENT_TIER_COSTS: Record<ImbuementTier, ImbuementTierCost> = {
  1: { tier: 1, roman: 'I', gold: 250, dust: 20, embers: 0, minUnlockedFloor: 1 },
  2: { tier: 2, roman: 'II', gold: 650, dust: 55, embers: 1, minUnlockedFloor: 1 },
  3: { tier: 3, roman: 'III', gold: 1400, dust: 110, embers: 2, minUnlockedFloor: 3 },
};

export interface ImbuementDef {
  id: ImbuementId;
  slot: ImbuementSlot;
  name: string;
  shortTag: string;
  colorHex: string;
  description: string;
  tierSummaries: [string, string, string];
}

export const IMBUEMENTS: Record<ImbuementId, ImbuementDef> = {
  vampiric_leech: {
    id: 'vampiric_leech',
    slot: 'weapon',
    name: 'Vampiric Leech',
    shortTag: 'LEECH',
    colorHex: '#f87171',
    description: 'Drains lifeforce from every weapon strike and offensive spell.',
    tierSummaries: ['+3% Life Leech (0.35× AoE)', '+5.5% Life Leech (0.35× AoE)', '+8% Life Leech (0.35× AoE)'],
  },
  arcane_siphon: {
    id: 'arcane_siphon',
    slot: 'weapon',
    name: 'Arcane Siphon',
    shortTag: 'SIPHON',
    colorHex: '#60a5fa',
    description: 'Harvests Mana on every kill and bolsters natural spirit regeneration.',
    tierSummaries: ['+5 MP/kill • +2 MP/s', '+9 MP/kill • +4 MP/s', '+15 MP/kill • +7 MP/s'],
  },
  critical_precision: {
    id: 'critical_precision',
    slot: 'weapon',
    name: 'Critical Precision',
    shortTag: 'CRIT',
    colorHex: '#facc15',
    description: 'Hones lethal strikes with elevated critical chance and impact.',
    tierSummaries: ['+8% Crit • +15% Crit DMG', '+15% Crit • +25% Crit DMG', '+22% Crit • +38% Crit DMG'],
  },
  elemental_ward: {
    id: 'elemental_ward',
    slot: 'armor',
    name: 'Elemental Ward',
    shortTag: 'WARD',
    colorHex: '#fb923c',
    description: 'Tempers armor against Fire, Earth, Death & Energy magic plus Max HP.',
    tierSummaries: ['+10% Elem Res • +30 HP', '+18% Elem Res • +65 HP', '+25% Elem Res • +105 HP'],
  },
  swift_stride: {
    id: 'swift_stride',
    slot: 'armor',
    name: 'Swift Stride',
    shortTag: 'SWIFT',
    colorHex: '#4ade80',
    description: 'Featherlight runic plating for dodging Phase II telegraphs and faster spell cadence.',
    tierSummaries: ['+14 SPD • +6% ATK • -5% CD', '+26 SPD • +12% ATK • -9% CD', '+40 SPD • +18% ATK • -14% CD'],
  },
  iron_bulwark: {
    id: 'iron_bulwark',
    slot: 'offhand',
    name: 'Iron Bulwark',
    shortTag: 'BULWARK',
    colorHex: '#e2e8f0',
    description: 'Reinforces shield-guard stability; Tier III adds +1 Shield Target cap!',
    tierSummaries: ['+4 ARM • +5 DEF • +6% Phys', '+8 ARM • +10 DEF • +12% Phys', '+13 ARM • +16 DEF • +18% Phys • +1 Shield Cap'],
  },
  spellweaver_focus: {
    id: 'spellweaver_focus',
    slot: 'offhand',
    name: "Spellweaver's Focus",
    shortTag: 'FOCUS',
    colorHex: '#c084fc',
    description: 'Etches astral channels into your offhand to trim cooldowns and Mana cost.',
    tierSummaries: ['-6% CD & MP • +2 ML', '-11% CD & MP • +3 ML', '-15% CD & MP • +5 ML'],
  },
};

export const IMBUEMENT_LIST: ImbuementDef[] = Object.values(IMBUEMENTS);

export function getImbuementsForSlot(slot: ImbuementSlot): ImbuementDef[] {
  return IMBUEMENT_LIST.filter((im) => im.slot === slot);
}

export function createDefaultForgeState(): ForgeState {
  return {
    abyssalDust: 0,
    bossEmbers: 0,
    chaosOrbs: 0,
    exaltOrbs: 0,
    corruptionOrbs: 0,
    activeImbuements: {},
    totalSalvaged: 0,
  };
}

export function isValidImbuementId(v: unknown): v is ImbuementId {
  return typeof v === 'string' && Object.hasOwn(IMBUEMENTS, v);
}

export function isValidImbuementTier(v: unknown): v is ImbuementTier {
  return v === 1 || v === 2 || v === 3;
}

export const SALVAGE_DUST_BY_RARITY: Record<ItemDef['rarity'], number> = {
  common: 8,
  uncommon: 16,
  rare: 32,
  epic: 65,
  legendary: 130,
};

export function isSalvageableEquipment(itemId: string): boolean {
  const def = getItemDef(itemId);
  if (!def) return false;
  if (def.category !== 'equipment') return false;
  // Never accidentally salvage an Amulet of Loss!
  if (itemId === 'amulet_of_loss') return false;
  return true;
}

export function getSalvageDustValue(itemId: string): number {
  const def = getItemDef(itemId);
  if (!def || !isSalvageableEquipment(itemId)) return 0;
  return SALVAGE_DUST_BY_RARITY[def.rarity] ?? 8;
}

export function computeDuplicateSalvagePlan(stash: InventoryStack[]): {
  duplicates: Array<{ itemId: string; salvageCount: number; dustYield: number }>;
  totalItems: number;
  totalDust: number;
} {
  const duplicates: Array<{ itemId: string; salvageCount: number; dustYield: number }> = [];
  let totalItems = 0;
  let totalDust = 0;
  for (const s of stash) {
    if (s.count <= 1) continue;
    if (!isSalvageableEquipment(s.itemId)) continue;
    const salvageCount = s.count - 1;
    const dustYield = salvageCount * getSalvageDustValue(s.itemId);
    duplicates.push({ itemId: s.itemId, salvageCount, dustYield });
    totalItems += salvageCount;
    totalDust += dustYield;
  }
  return { duplicates, totalItems, totalDust };
}

export function getBossEmberDropCount(floorNumber: number): number {
  return floorNumber >= 3 ? 2 : 1;
}

export interface ImbuementStatModifiers {
  hitLifeLeechPct: number;
  manaOnKill: number;
  manaRegenBonus: number;
  critChance: number;
  critDamageBonus: number;
  elemResist: number;
  maxHpBonus: number;
  speedBonus: number;
  attackSpeedBonus: number;
  armorBonus: number;
  shieldDefBonus: number;
  physicalResistBonus: number;
  extraShieldTargets: number;
  cooldownMult: number;
  manaCostMult: number;
  magicLevelBonus: number;
}

export function computeImbuementModifiers(
  active?: Partial<Record<ImbuementSlot, ActiveImbuement>>,
): ImbuementStatModifiers {
  const out: ImbuementStatModifiers = {
    hitLifeLeechPct: 0,
    manaOnKill: 0,
    manaRegenBonus: 0,
    critChance: 0,
    critDamageBonus: 0,
    elemResist: 0,
    maxHpBonus: 0,
    speedBonus: 0,
    attackSpeedBonus: 0,
    armorBonus: 0,
    shieldDefBonus: 0,
    physicalResistBonus: 0,
    extraShieldTargets: 0,
    cooldownMult: 1,
    manaCostMult: 1,
    magicLevelBonus: 0,
  };
  if (!active) return out;

  for (const entry of Object.values(active)) {
    if (!entry) continue;
    const idx = Math.max(0, Math.min(2, entry.tier - 1));
    switch (entry.id) {
      case 'vampiric_leech':
        out.hitLifeLeechPct += [0.03, 0.055, 0.08][idx]!;
        break;
      case 'arcane_siphon':
        out.manaOnKill += [5, 9, 15][idx]!;
        out.manaRegenBonus += [2, 4, 7][idx]!;
        break;
      case 'critical_precision':
        out.critChance += [0.08, 0.15, 0.22][idx]!;
        out.critDamageBonus += [0.15, 0.25, 0.38][idx]!;
        break;
      case 'elemental_ward':
        out.elemResist += [0.1, 0.18, 0.25][idx]!;
        out.maxHpBonus += [30, 65, 105][idx]!;
        break;
      case 'swift_stride':
        out.speedBonus += [14, 26, 40][idx]!;
        out.attackSpeedBonus += [0.06, 0.12, 0.18][idx]!;
        out.cooldownMult *= [0.95, 0.91, 0.86][idx]!;
        break;
      case 'iron_bulwark':
        out.armorBonus += [4, 8, 13][idx]!;
        out.shieldDefBonus += [5, 10, 16][idx]!;
        out.physicalResistBonus += [0.06, 0.12, 0.18][idx]!;
        if (entry.tier === 3) out.extraShieldTargets += 1;
        break;
      case 'spellweaver_focus':
        out.cooldownMult *= [0.94, 0.89, 0.85][idx]!;
        out.manaCostMult *= [0.94, 0.89, 0.85][idx]!;
        out.magicLevelBonus += [2, 3, 5][idx]!;
        break;
    }
  }
  return out;
}

export function listActiveImbuements(
  active?: Partial<Record<ImbuementSlot, ActiveImbuement>>,
): Array<{ slot: ImbuementSlot; def: ImbuementDef; tier: ImbuementTier; roman: 'I' | 'II' | 'III' }> {
  if (!active) return [];
  const slots: ImbuementSlot[] = ['weapon', 'armor', 'offhand'];
  const list: Array<{ slot: ImbuementSlot; def: ImbuementDef; tier: ImbuementTier; roman: 'I' | 'II' | 'III' }> = [];
  for (const slot of slots) {
    const entry = active[slot];
    if (!entry) continue;
    const def = IMBUEMENTS[entry.id];
    if (!def) continue;
    list.push({ slot, def, tier: entry.tier, roman: IMBUEMENT_TIER_COSTS[entry.tier].roman });
  }
  return list;
}

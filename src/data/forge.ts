import { getItemDef } from './items';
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
  activeImbuements: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  totalSalvaged: number;
}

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
    tierSummaries: ['+4% Life Leech on hit', '+7% Life Leech on hit', '+11% Life Leech on hit'],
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
    name: 'Flame & Frost Ward',
    shortTag: 'WARD',
    colorHex: '#fb923c',
    description: 'Tempers armor against Dragon breath, Lich death magic, and caldera heat.',
    tierSummaries: ['+12% Elem Res • +40 HP', '+22% Elem Res • +85 HP', '+32% Elem Res • +140 HP'],
  },
  swift_stride: {
    id: 'swift_stride',
    slot: 'armor',
    name: 'Swift Stride',
    shortTag: 'SWIFT',
    colorHex: '#4ade80',
    description: 'Featherlight runic plating for dodging Phase II boss telegraphs.',
    tierSummaries: ['+14 SPD • +6% ATK SPD', '+26 SPD • +12% ATK SPD', '+40 SPD • +18% ATK SPD'],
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
    tierSummaries: ['-7% CD & MP • +2 ML', '-13% CD & MP • +4 ML', '-20% CD & MP • +7 ML'],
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
    activeImbuements: {},
    totalSalvaged: 0,
  };
}

export function isValidImbuementId(v: unknown): v is ImbuementId {
  return typeof v === 'string' && v in IMBUEMENTS;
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
        out.hitLifeLeechPct += [0.04, 0.07, 0.11][idx]!;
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
        out.elemResist += [0.12, 0.22, 0.32][idx]!;
        out.maxHpBonus += [40, 85, 140][idx]!;
        break;
      case 'swift_stride':
        out.speedBonus += [14, 26, 40][idx]!;
        out.attackSpeedBonus += [0.06, 0.12, 0.18][idx]!;
        break;
      case 'iron_bulwark':
        out.armorBonus += [4, 8, 13][idx]!;
        out.shieldDefBonus += [5, 10, 16][idx]!;
        out.physicalResistBonus += [0.06, 0.12, 0.18][idx]!;
        if (entry.tier === 3) out.extraShieldTargets += 1;
        break;
      case 'spellweaver_focus':
        out.cooldownMult *= [0.93, 0.87, 0.8][idx]!;
        out.manaCostMult *= [0.93, 0.86, 0.8][idx]!;
        out.magicLevelBonus += [2, 4, 7][idx]!;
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

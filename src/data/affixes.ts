import { getItemDef } from './items';
import type { EquipmentSlot, ItemRarity } from './types';

export type AffixTier = 1 | 2 | 3 | 4 | 5;
export type AffixSlotGroup = 'prefix' | 'suffix';
export type LootFilterMode = 'all' | 'hide_common' | 'rare_plus';
export type CraftingOrbId = 'chaos_orb' | 'exalt_orb' | 'corruption_orb';

export type AffixId =
  | 'flat_atk'
  | 'pct_atk'
  | 'crit_chance'
  | 'crit_mult'
  | 'attack_speed'
  | 'magic_level'
  | 'cooldown_recovery'
  | 'life_leech'
  | 'mana_on_kill'
  | 'spell_damage'
  | 'max_hp'
  | 'max_mana'
  | 'flat_armor'
  | 'shield_def'
  | 'all_resist'
  | 'fire_resist'
  | 'earth_resist'
  | 'energy_resist'
  | 'death_resist'
  | 'move_speed'
  | 'gold_find'
  | 'loot_luck';

export interface AffixDef {
  id: AffixId;
  group: AffixSlotGroup;
  name: string;
  label: string;
  isPercent?: boolean;
  /** Which equipment slots can naturally roll this affix */
  slots: EquipmentSlot[];
  /** Min/max value ranges per Tier 1..5 */
  tiers: Record<AffixTier, [number, number]>;
}

export interface GearAffixRoll {
  affixId: AffixId;
  tier: AffixTier;
  value: number;
  /** True when overcharged +35% by an Abyssal Corruption Orb */
  isSuperTier?: boolean;
}

export type CorruptedImplicitId =
  | 'corrupt_all_spells'
  | 'corrupt_crit_mult'
  | 'corrupt_cdr'
  | 'corrupt_all_res'
  | 'corrupt_shield_target'
  | 'corrupt_dual_leech';

export interface CorruptedImplicitDef {
  id: CorruptedImplicitId;
  name: string;
  summary: string;
  value: number;
}

export interface CorruptedImplicitRoll {
  id: CorruptedImplicitId;
  value: number;
}

export interface GearInstance {
  uid: string;
  itemId: string;
  itemLevel: number;
  affixes: GearAffixRoll[];
  corrupted?: boolean;
  corruptedImplicit?: CorruptedImplicitRoll;
  bricked?: boolean;
  /** Star-locked against Bulk Salvage & Quick-Sell */
  favorite?: boolean;
}

export const AFFIX_DEFS: Record<AffixId, AffixDef> = {
  flat_atk: {
    id: 'flat_atk',
    group: 'prefix',
    name: 'Brutal',
    label: 'Attack',
    slots: ['weapon', 'ring', 'amulet'],
    tiers: { 1: [2, 4], 2: [5, 7], 3: [8, 11], 4: [12, 16], 5: [17, 23] },
  },
  pct_atk: {
    id: 'pct_atk',
    group: 'prefix',
    name: 'Executioner’s',
    label: 'Melee & Weapon DMG',
    isPercent: true,
    slots: ['weapon', 'ring'],
    tiers: { 1: [4, 7], 2: [8, 12], 3: [13, 17], 4: [18, 23], 5: [24, 30] },
  },
  spell_damage: {
    id: 'spell_damage',
    group: 'prefix',
    name: 'Runebound',
    label: 'Spell Damage',
    isPercent: true,
    slots: ['weapon', 'shield', 'amulet', 'ring'],
    tiers: { 1: [4, 7], 2: [8, 12], 3: [13, 17], 4: [18, 24], 5: [25, 32] },
  },
  magic_level: {
    id: 'magic_level',
    group: 'prefix',
    name: 'Arcanist’s',
    label: 'Magic Level',
    slots: ['weapon', 'armor', 'shield', 'amulet', 'ring'],
    tiers: { 1: [1, 1], 2: [1, 2], 3: [2, 3], 4: [3, 4], 5: [4, 6] },
  },
  max_hp: {
    id: 'max_hp',
    group: 'prefix',
    name: 'Titan’s',
    label: 'Max HP',
    slots: ['armor', 'shield', 'boots', 'amulet', 'ring'],
    tiers: { 1: [18, 32], 2: [35, 55], 3: [58, 85], 4: [90, 125], 5: [130, 180] },
  },
  max_mana: {
    id: 'max_mana',
    group: 'prefix',
    name: 'Astral',
    label: 'Max Mana',
    slots: ['armor', 'shield', 'amulet', 'ring'],
    tiers: { 1: [15, 28], 2: [30, 48], 3: [52, 75], 4: [80, 110], 5: [115, 160] },
  },
  flat_armor: {
    id: 'flat_armor',
    group: 'prefix',
    name: 'Bastion',
    label: 'Armor',
    slots: ['armor', 'shield', 'boots'],
    tiers: { 1: [2, 3], 2: [4, 6], 3: [7, 9], 4: [10, 13], 5: [14, 18] },
  },
  shield_def: {
    id: 'shield_def',
    group: 'prefix',
    name: 'Aegis',
    label: 'Shield Def',
    slots: ['shield', 'armor'],
    tiers: { 1: [2, 4], 2: [5, 7], 3: [8, 11], 4: [12, 15], 5: [16, 21] },
  },
  crit_chance: {
    id: 'crit_chance',
    group: 'suffix',
    name: 'of Precision',
    label: 'Crit Chance',
    isPercent: true,
    slots: ['weapon', 'ring', 'amulet', 'shield'],
    tiers: { 1: [2, 3], 2: [4, 5], 3: [6, 8], 4: [9, 11], 5: [12, 15] },
  },
  crit_mult: {
    id: 'crit_mult',
    group: 'suffix',
    name: 'of Ruin',
    label: 'Crit Multiplier',
    isPercent: true,
    slots: ['weapon', 'ring', 'amulet'],
    tiers: { 1: [8, 12], 2: [14, 20], 3: [22, 30], 4: [32, 42], 5: [45, 58] },
  },
  attack_speed: {
    id: 'attack_speed',
    group: 'suffix',
    name: 'of Alacrity',
    label: 'Attack Speed',
    isPercent: true,
    slots: ['weapon', 'ring', 'boots'],
    tiers: { 1: [3, 5], 2: [6, 8], 3: [9, 12], 4: [13, 16], 5: [17, 22] },
  },
  cooldown_recovery: {
    id: 'cooldown_recovery',
    group: 'suffix',
    name: 'of Cadence',
    label: 'Cooldown Recovery',
    isPercent: true,
    slots: ['amulet', 'ring', 'boots', 'shield'],
    tiers: { 1: [3, 4], 2: [5, 7], 3: [8, 10], 4: [11, 14], 5: [15, 18] },
  },
  life_leech: {
    id: 'life_leech',
    group: 'suffix',
    name: 'of the Leech',
    label: 'Life Leech',
    isPercent: true,
    slots: ['weapon', 'ring', 'amulet'],
    tiers: { 1: [1, 2], 2: [2, 3], 3: [3, 4], 4: [5, 6], 5: [7, 8] },
  },
  mana_on_kill: {
    id: 'mana_on_kill',
    group: 'suffix',
    name: 'of Siphoning',
    label: 'Mana on Kill',
    slots: ['weapon', 'shield', 'ring', 'amulet'],
    tiers: { 1: [2, 3], 2: [4, 5], 3: [6, 8], 4: [9, 12], 5: [13, 17] },
  },
  all_resist: {
    id: 'all_resist',
    group: 'suffix',
    name: 'of the Ward',
    label: 'All Resistances',
    isPercent: true,
    slots: ['armor', 'shield', 'amulet', 'ring'],
    tiers: { 1: [3, 4], 2: [5, 7], 3: [8, 10], 4: [11, 14], 5: [15, 18] },
  },
  fire_resist: {
    id: 'fire_resist',
    group: 'suffix',
    name: 'of the Salamander',
    label: 'Fire Resist',
    isPercent: true,
    slots: ['armor', 'shield', 'boots', 'ring'],
    tiers: { 1: [5, 8], 2: [9, 13], 3: [14, 18], 4: [19, 24], 5: [25, 32] },
  },
  earth_resist: {
    id: 'earth_resist',
    group: 'suffix',
    name: 'of the Antidote',
    label: 'Earth Resist',
    isPercent: true,
    slots: ['armor', 'shield', 'boots', 'ring'],
    tiers: { 1: [5, 8], 2: [9, 13], 3: [14, 18], 4: [19, 24], 5: [25, 32] },
  },
  energy_resist: {
    id: 'energy_resist',
    group: 'suffix',
    name: 'of Grounding',
    label: 'Energy Resist',
    isPercent: true,
    slots: ['armor', 'shield', 'boots', 'ring'],
    tiers: { 1: [5, 8], 2: [9, 13], 3: [14, 18], 4: [19, 24], 5: [25, 32] },
  },
  death_resist: {
    id: 'death_resist',
    group: 'suffix',
    name: 'of the Saint',
    label: 'Death Resist',
    isPercent: true,
    slots: ['armor', 'shield', 'amulet', 'ring'],
    tiers: { 1: [5, 8], 2: [9, 13], 3: [14, 18], 4: [19, 24], 5: [25, 32] },
  },
  move_speed: {
    id: 'move_speed',
    group: 'suffix',
    name: 'of the Wind',
    label: 'Move Speed',
    slots: ['boots', 'ring', 'amulet'],
    tiers: { 1: [5, 8], 2: [9, 13], 3: [14, 18], 4: [19, 24], 5: [25, 32] },
  },
  gold_find: {
    id: 'gold_find',
    group: 'suffix',
    name: 'of Avarice',
    label: 'Gold Find',
    isPercent: true,
    slots: ['boots', 'ring', 'amulet', 'armor'],
    tiers: { 1: [6, 10], 2: [11, 16], 3: [17, 23], 4: [24, 32], 5: [33, 45] },
  },
  loot_luck: {
    id: 'loot_luck',
    group: 'suffix',
    name: 'of Fortune',
    label: 'Rare & Unique Odds',
    isPercent: true,
    slots: ['amulet', 'ring', 'boots'],
    tiers: { 1: [4, 7], 2: [8, 12], 3: [13, 18], 4: [19, 25], 5: [26, 35] },
  },
};

export const AFFIX_LIST: AffixDef[] = Object.values(AFFIX_DEFS);

export const CORRUPTED_IMPLICITS: Record<CorruptedImplicitId, CorruptedImplicitDef> = {
  corrupt_all_spells: {
    id: 'corrupt_all_spells',
    name: '+2 All Spell Power (Magic Level)',
    summary: '+2 Magic Level & +12% Spell Damage',
    value: 2,
  },
  corrupt_crit_mult: {
    id: 'corrupt_crit_mult',
    name: '+22% Critical Strike Multiplier',
    summary: '+22% Crit Multiplier & +4% Crit Chance',
    value: 22,
  },
  corrupt_cdr: {
    id: 'corrupt_cdr',
    name: '+12% Cooldown Recovery',
    summary: 'Spells & active abilities recharge 12% faster',
    value: 12,
  },
  corrupt_all_res: {
    id: 'corrupt_all_res',
    name: '+12% All Elemental & Physical Resist',
    summary: '+12% Fire, Earth, Energy, Death & Physical Resist',
    value: 12,
  },
  corrupt_shield_target: {
    id: 'corrupt_shield_target',
    name: '+1 Max Shield Block Target',
    summary: 'Block +1 additional simultaneous melee attacker before Shield Break',
    value: 1,
  },
  corrupt_dual_leech: {
    id: 'corrupt_dual_leech',
    name: '+5% Life Leech & +8 Mana on Kill',
    summary: 'Sustains HP & Mana during frantic Endless packs',
    value: 5,
  },
};

export const CORRUPTED_IMPLICIT_LIST: CorruptedImplicitDef[] = Object.values(CORRUPTED_IMPLICITS);

export type RngFn = () => number;

let uidCounter = 1;
export function generateGearUid(prefix = 'g'): string {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function getMaxTierForItemLevel(itemLevel: number): AffixTier {
  if (itemLevel >= 14) return 5;
  if (itemLevel >= 10) return 4;
  if (itemLevel >= 6) return 3;
  if (itemLevel >= 3) return 2;
  return 1;
}

export function getAffixCountForRarity(rarity: ItemRarity, isClassUnique?: boolean): number {
  if (isClassUnique || rarity === 'legendary') return 3;
  if (rarity === 'epic') return 3;
  if (rarity === 'rare') return 2;
  return 1;
}

function pickRandomInt(min: number, max: number, rng: RngFn): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function pickTierForItemLevel(itemLevel: number, rng: RngFn, floorBoost = 0): AffixTier {
  const maxTier = getMaxTierForItemLevel(itemLevel);
  const minTier = Math.max(1, Math.min(maxTier, maxTier - 2 + floorBoost)) as AffixTier;
  // Bias slightly toward upper tiers at higher itemLevel
  const roll = Math.pow(rng(), 0.72);
  const tier = Math.min(maxTier, Math.max(minTier, minTier + Math.floor(roll * (maxTier - minTier + 1))));
  return tier as AffixTier;
}

export function rollSingleAffix(
  slot: EquipmentSlot,
  itemLevel: number,
  excludeIds: ReadonlySet<AffixId>,
  rng: RngFn = Math.random,
  tierFloorBoost = 0,
): GearAffixRoll | null {
  const candidates = AFFIX_LIST.filter(
    (a) => a.slots.includes(slot) && !excludeIds.has(a.id),
  );
  if (candidates.length === 0) return null;
  const def = candidates[Math.floor(rng() * candidates.length)]!;
  const tier = pickTierForItemLevel(itemLevel, rng, tierFloorBoost);
  const [min, max] = def.tiers[tier];
  const value = pickRandomInt(min, max, rng);
  return { affixId: def.id, tier, value };
}

/**
 * Rolls a fresh GearInstance for any equipment itemId at a given itemLevel.
 * ItemLevel naturally scales with Floor/Depth (Floor 1 = iLvl 2, Floor 4 = iLvl 9, Depth -8 = iLvl 17).
 */
export function rollGearInstance(
  itemId: string,
  itemLevel: number,
  rng: RngFn = Math.random,
  opts?: { affixCountOverride?: number; uid?: string; favorite?: boolean },
): GearInstance {
  const def = getItemDef(itemId);
  const slot: EquipmentSlot = def?.slot ?? 'ring';
  const clampedIlvl = Math.max(1, Math.min(30, Math.floor(itemLevel)));
  const count =
    opts?.affixCountOverride !== undefined
      ? Math.max(0, Math.min(4, opts.affixCountOverride))
      : def?.id === 'amulet_of_loss'
        ? 1
        : getAffixCountForRarity(def?.rarity ?? 'common', def?.isClassUnique);

  const used = new Set<AffixId>();
  const affixes: GearAffixRoll[] = [];
  const floorBoost = def?.isClassUnique || def?.rarity === 'legendary' ? 1 : 0;

  for (let i = 0; i < count; i++) {
    const roll = rollSingleAffix(slot, clampedIlvl, used, rng, floorBoost);
    if (!roll) break;
    used.add(roll.affixId);
    affixes.push(roll);
  }

  return {
    uid: opts?.uid ?? generateGearUid('g'),
    itemId,
    itemLevel: clampedIlvl,
    affixes,
    ...(opts?.favorite ? { favorite: true } : {}),
  };
}

/** Computes realistic drop ItemLevel from dungeon floor/depth, Terrorized state, and Atlas bonus. */
export function computeDropItemLevel(
  floorNumber: number,
  opts?: { isBoss?: boolean; isElite?: boolean; isTerrorized?: boolean; atlasBonus?: number },
): number {
  const base = Math.max(1, floorNumber * 2);
  let ilvl = base;
  if (opts?.isElite) ilvl += 1;
  if (opts?.isBoss) ilvl += 2;
  if (opts?.isTerrorized) ilvl += 2;
  if (opts?.atlasBonus) ilvl += opts.atlasBonus;
  return Math.max(1, Math.min(25, Math.floor(ilvl)));
}

/** Chaos Reforge Orb: re-rolls all affixes cleanly on a non-corrupted item. */
export function applyChaosReforge(
  instance: GearInstance,
  rng: RngFn = Math.random,
): { ok: boolean; next: GearInstance; summary: string } {
  if (instance.corrupted) {
    return { ok: false, next: instance, summary: 'Corrupted items are permanently locked and cannot be reforged.' };
  }
  const def = getItemDef(instance.itemId);
  const targetCount = Math.max(
    instance.affixes.length,
    getAffixCountForRarity(def?.rarity ?? 'rare', def?.isClassUnique),
  );
  const rerolled = rollGearInstance(instance.itemId, Math.max(instance.itemLevel, 3), rng, {
    affixCountOverride: Math.min(4, targetCount),
    uid: instance.uid,
    favorite: instance.favorite,
  });
  return {
    ok: true,
    next: rerolled,
    summary: `Chaos Reforged ${def?.name ?? instance.itemId} (${rerolled.affixes.length} fresh affixes)!`,
  };
}

/** Exalted Ember Slam: adds +1 brand-new affix to any non-corrupted item with < 4 affixes. */
export function applyExaltSlam(
  instance: GearInstance,
  rng: RngFn = Math.random,
): { ok: boolean; next: GearInstance; added?: GearAffixRoll; summary: string } {
  if (instance.corrupted) {
    return { ok: false, next: instance, summary: 'Corrupted items cannot be Exalt Slammed.' };
  }
  if (instance.affixes.length >= 4) {
    return { ok: false, next: instance, summary: 'Item already holds the maximum 4 affixes!' };
  }
  const def = getItemDef(instance.itemId);
  const slot: EquipmentSlot = def?.slot ?? 'ring';
  const used = new Set<AffixId>(instance.affixes.map((a) => a.affixId));
  const added = rollSingleAffix(slot, Math.max(instance.itemLevel, 6), used, rng, 1);
  if (!added) {
    return { ok: false, next: instance, summary: 'No additional eligible affixes remain for this slot.' };
  }
  const next: GearInstance = {
    ...instance,
    affixes: [...instance.affixes, added],
  };
  return {
    ok: true,
    next,
    added,
    summary: `Exalt Slammed ${formatAffixRoll(added)} onto ${def?.name ?? instance.itemId}!`,
  };
}

export type CorruptionOutcome = 'implicit' | 'overcharge' | 'locked' | 'brick_warp';

/**
 * Abyssal Corruption Orb (Vaal-style irreversible 1-time gamble, NEVER destroys the item):
 * - 40%: Massive Corrupted Implicit
 * - 25%: Tier S+ Overcharge (+35% on 1 existing affix)
 * - 20%: Sealed Lock (corrupted, no change)
 * - 15%: Bricked Warp (re-rolls lower-tier cursed affixes, scarred)
 */
export function applyAbyssalCorruption(
  instance: GearInstance,
  rng: RngFn = Math.random,
): { ok: boolean; outcome?: CorruptionOutcome; next: GearInstance; summary: string } {
  if (instance.corrupted) {
    return { ok: false, next: instance, summary: 'Item is already Corrupted and permanently sealed.' };
  }
  const def = getItemDef(instance.itemId);
  const roll = rng();

  if (roll < 0.4) {
    const imp = CORRUPTED_IMPLICIT_LIST[Math.floor(rng() * CORRUPTED_IMPLICIT_LIST.length)]!;
    const next: GearInstance = {
      ...instance,
      corrupted: true,
      corruptedImplicit: { id: imp.id, value: imp.value },
    };
    return {
      ok: true,
      outcome: 'implicit',
      next,
      summary: `CORRUPTION JACKPOT! ${def?.name ?? instance.itemId} gained [${imp.name}]!`,
    };
  }

  if (roll < 0.65 && instance.affixes.length > 0) {
    const idx = Math.floor(rng() * instance.affixes.length);
    const boosted = instance.affixes.map((a, i) =>
      i === idx
        ? {
            ...a,
            value: Math.max(a.value + 1, Math.round(a.value * 1.35)),
            isSuperTier: true,
          }
        : a,
    );
    const next: GearInstance = {
      ...instance,
      affixes: boosted,
      corrupted: true,
    };
    return {
      ok: true,
      outcome: 'overcharge',
      next,
      summary: `OVERCHARGED S+! ${formatAffixRoll(boosted[idx]!)} surged +35% and locked!`,
    };
  }

  if (roll < 0.85) {
    const next: GearInstance = {
      ...instance,
      corrupted: true,
    };
    return {
      ok: true,
      outcome: 'locked',
      next,
      summary: `CORRUPTED SEAL: ${def?.name ?? instance.itemId} resisted mutation and is now permanently locked.`,
    };
  }

  // 15% Brick-Warp: re-rolls to scarred lower-tier affixes (item preserved, never poofed)
  const warped = rollGearInstance(instance.itemId, Math.max(1, Math.floor(instance.itemLevel * 0.5)), rng, {
    affixCountOverride: Math.max(1, Math.min(2, instance.affixes.length)),
    uid: instance.uid,
    favorite: instance.favorite,
  });
  const next: GearInstance = {
    ...warped,
    corrupted: true,
    bricked: true,
  };
  return {
    ok: true,
    outcome: 'brick_warp',
    next,
    summary: `CORRUPTION BRICK-WARP! ${def?.name ?? instance.itemId} twisted into a scarred cursed roll.`,
  };
}

export interface AggregatedAffixBonuses {
  attackBonus: number;
  meleeDamagePct: number;
  spellDamagePct: number;
  magicLevelBonus: number;
  maxHpBonus: number;
  maxManaBonus: number;
  armor: number;
  shieldDef: number;
  critChance: number;
  critDamageBonus: number;
  attackSpeedPct: number;
  cooldownReduction: number;
  lifeLeechPct: number;
  manaOnKill: number;
  fireResist: number;
  earthResist: number;
  energyResist: number;
  deathResist: number;
  physicalResist: number;
  speedBonus: number;
  goldFindPct: number;
  lootLuckPct: number;
  extraShieldTargets: number;
}

export function computeGearInstanceBonuses(
  instances: Iterable<GearInstance | undefined>,
): AggregatedAffixBonuses {
  const out: AggregatedAffixBonuses = {
    attackBonus: 0,
    meleeDamagePct: 0,
    spellDamagePct: 0,
    magicLevelBonus: 0,
    maxHpBonus: 0,
    maxManaBonus: 0,
    armor: 0,
    shieldDef: 0,
    critChance: 0,
    critDamageBonus: 0,
    attackSpeedPct: 0,
    cooldownReduction: 0,
    lifeLeechPct: 0,
    manaOnKill: 0,
    fireResist: 0,
    earthResist: 0,
    energyResist: 0,
    deathResist: 0,
    physicalResist: 0,
    speedBonus: 0,
    goldFindPct: 0,
    lootLuckPct: 0,
    extraShieldTargets: 0,
  };

  for (const inst of instances) {
    if (!inst) continue;
    for (const roll of inst.affixes) {
      const v = roll.value;
      switch (roll.affixId) {
        case 'flat_atk':
          out.attackBonus += v;
          break;
        case 'pct_atk':
          out.meleeDamagePct += v / 100;
          break;
        case 'spell_damage':
          out.spellDamagePct += v / 100;
          break;
        case 'magic_level':
          out.magicLevelBonus += v;
          break;
        case 'max_hp':
          out.maxHpBonus += v;
          break;
        case 'max_mana':
          out.maxManaBonus += v;
          break;
        case 'flat_armor':
          out.armor += v;
          break;
        case 'shield_def':
          out.shieldDef += v;
          break;
        case 'crit_chance':
          out.critChance += v / 100;
          break;
        case 'crit_mult':
          out.critDamageBonus += v / 100;
          break;
        case 'attack_speed':
          out.attackSpeedPct += v / 100;
          break;
        case 'cooldown_recovery':
          out.cooldownReduction += v / 100;
          break;
        case 'life_leech':
          out.lifeLeechPct += v / 100;
          break;
        case 'mana_on_kill':
          out.manaOnKill += v;
          break;
        case 'all_resist':
          out.fireResist += v / 100;
          out.earthResist += v / 100;
          out.energyResist += v / 100;
          out.deathResist += v / 100;
          out.physicalResist += v / 100;
          break;
        case 'fire_resist':
          out.fireResist += v / 100;
          break;
        case 'earth_resist':
          out.earthResist += v / 100;
          break;
        case 'energy_resist':
          out.energyResist += v / 100;
          break;
        case 'death_resist':
          out.deathResist += v / 100;
          break;
        case 'move_speed':
          out.speedBonus += v;
          break;
        case 'gold_find':
          out.goldFindPct += v / 100;
          break;
        case 'loot_luck':
          out.lootLuckPct += v / 100;
          break;
      }
    }

    if (inst.corruptedImplicit) {
      switch (inst.corruptedImplicit.id) {
        case 'corrupt_all_spells':
          out.magicLevelBonus += 2;
          out.spellDamagePct += 0.12;
          break;
        case 'corrupt_crit_mult':
          out.critDamageBonus += 0.22;
          out.critChance += 0.04;
          break;
        case 'corrupt_cdr':
          out.cooldownReduction += 0.12;
          break;
        case 'corrupt_all_res':
          out.fireResist += 0.12;
          out.earthResist += 0.12;
          out.energyResist += 0.12;
          out.deathResist += 0.12;
          out.physicalResist += 0.12;
          break;
        case 'corrupt_shield_target':
          out.extraShieldTargets += 1;
          break;
        case 'corrupt_dual_leech':
          out.lifeLeechPct += 0.05;
          out.manaOnKill += 8;
          break;
      }
    }
  }

  return out;
}

export function formatAffixRoll(roll: GearAffixRoll): string {
  const def = AFFIX_DEFS[roll.affixId];
  if (!def) return `+${roll.value}`;
  const unit = def.isPercent ? '%' : '';
  const tierTag = roll.isSuperTier ? 'T5+ S' : `T${roll.tier}`;
  return `+${roll.value}${unit} ${def.label} [${tierTag}]`;
}

export function formatCorruptedImplicit(imp: CorruptedImplicitRoll): string {
  return CORRUPTED_IMPLICITS[imp.id]?.name ?? 'Corrupted Implicit';
}

export function getGearInstanceScore(inst: GearInstance): number {
  const def = getItemDef(inst.itemId);
  const rarityPts =
    def?.isClassUnique || def?.rarity === 'legendary'
      ? 100
      : def?.rarity === 'epic'
        ? 70
        : def?.rarity === 'rare'
          ? 45
          : def?.rarity === 'uncommon'
            ? 25
            : 10;
  let affixPts = 0;
  for (const a of inst.affixes) {
    affixPts += a.tier * 12 + (a.isSuperTier ? 28 : 0);
  }
  const corruptPts = inst.corruptedImplicit ? 45 : inst.bricked ? -15 : 0;
  return rarityPts + affixPts + corruptPts + inst.itemLevel * 2;
}

export function sanitizeGearInstance(raw: unknown): GearInstance | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.itemId !== 'string') return null;
  const def = getItemDef(r.itemId);
  if (!def || def.category !== 'equipment') return null;
  const uid = typeof r.uid === 'string' && r.uid.trim() ? r.uid.trim().slice(0, 48) : generateGearUid('g');
  const itemLevel =
    typeof r.itemLevel === 'number' && Number.isFinite(r.itemLevel)
      ? Math.max(1, Math.min(30, Math.floor(r.itemLevel)))
      : 1;
  const affixes: GearAffixRoll[] = [];
  if (Array.isArray(r.affixes)) {
    const seen = new Set<AffixId>();
    for (const a of r.affixes) {
      if (!a || typeof a !== 'object') continue;
      const ar = a as Record<string, unknown>;
      if (typeof ar.affixId !== 'string' || !(ar.affixId in AFFIX_DEFS)) continue;
      const aid = ar.affixId as AffixId;
      if (seen.has(aid)) continue;
      const tierNum =
        typeof ar.tier === 'number' && Number.isFinite(ar.tier)
          ? Math.max(1, Math.min(5, Math.floor(ar.tier)))
          : 1;
      const tier = tierNum as AffixTier;
      const [lo, hi] = AFFIX_DEFS[aid].tiers[tier];
      const maxCap = Math.ceil(hi * 1.45);
      const val =
        typeof ar.value === 'number' && Number.isFinite(ar.value)
          ? Math.max(lo, Math.min(maxCap, Math.floor(ar.value)))
          : lo;
      seen.add(aid);
      affixes.push({
        affixId: aid,
        tier,
        value: val,
        ...(ar.isSuperTier === true ? { isSuperTier: true } : {}),
      });
      if (affixes.length >= 4) break;
    }
  }
  let corruptedImplicit: CorruptedImplicitRoll | undefined;
  if (r.corruptedImplicit && typeof r.corruptedImplicit === 'object') {
    const ci = r.corruptedImplicit as Record<string, unknown>;
    if (typeof ci.id === 'string' && ci.id in CORRUPTED_IMPLICITS) {
      const cid = ci.id as CorruptedImplicitId;
      corruptedImplicit = { id: cid, value: CORRUPTED_IMPLICITS[cid].value };
    }
  }
  return {
    uid,
    itemId: r.itemId,
    itemLevel,
    affixes,
    ...(r.corrupted === true ? { corrupted: true } : {}),
    ...(corruptedImplicit ? { corruptedImplicit } : {}),
    ...(r.bricked === true ? { bricked: true } : {}),
    ...(r.favorite === true ? { favorite: true } : {}),
  };
}

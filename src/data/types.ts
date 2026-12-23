export type ElementType =
  | 'physical'
  | 'fire'
  | 'ice'
  | 'energy'
  | 'earth'
  | 'death'
  | 'holy';

export type VocationId = 'adventurer' | 'knight' | 'sorcerer' | 'paladin' | 'druid';
export type ChosenVocationId = 'knight' | 'sorcerer' | 'paladin' | 'druid';

export type BlessingId = 'preservation' | 'phoenix' | 'wisdom';

export type AbyssalSealId =
  | 'seal_hunter'
  | 'seal_backspawn'
  | 'seal_siphoned_blood'
  | 'seal_enraged_sovereign'
  | 'seal_closing_dark';

export type PinnacleMode = 'demon_crucible' | 'cinder_labyrinth';

export interface AbyssalSealDef {
  id: AbyssalSealId;
  name: string;
  shortLabel: string;
  accentColor: string;
  penalty: string;
  twist: string;
  goldBonus: number;
  xpBonus: number;
  rareLootBonus: number;
}

export type RelicSetId =
  | 'dragonscale_vanguard'
  | 'sovereign_of_night'
  | 'tempest_archmage'
  | 'windwalker_ranger';

export interface RelicSetDef {
  id: RelicSetId;
  name: string;
  accentColor: string;
  pieceIds: string[];
  bonus2pcLabel: string;
}

export type BiomeId = 'catacombs' | 'necropolis' | 'caldera' | 'sanctum';

export type CooldownGroup = 'attack' | 'healing' | 'support' | 'potion';

export type SpellShape =
  | 'self'
  | 'radial'
  | 'cone'
  | 'beam'
  | 'projectile'
  | 'aoe_cursor'
  | 'tile_wall';

export type StatusEffectType =
  | 'haste'
  | 'magic_shield'
  | 'blood_rage'
  | 'iron_guard'
  | 'eagle_eye'
  | 'radiant_ward'
  | 'regen'
  | 'chill'
  | 'light'
  | 'paralyze'
  | 'poison'
  | 'burn'
  | 'drunk'
  | 'invisible'
  | 'purify_ward'
  | 'shrine_fury'
  | 'shrine_mana'
  | 'resist_shred'
  | 'abyssal_surge';

export type EquipmentSlot =
  | 'helmet'
  | 'armor'
  | 'legs'
  | 'boots'
  | 'weapon'
  | 'shield'
  | 'amulet'
  | 'ring';

export type ItemCategory = 'equipment' | 'potion' | 'rune' | 'food' | 'currency';

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export type Direction4 = 'down' | 'left' | 'right' | 'up';

export interface Vec2 {
  x: number;
  y: number;
}

export interface SpellDef {
  id: string;
  name: string;
  /** Short crisp overhead combat shout (English, 100% original IP) */
  shout: string;
  shortLabel: string;
  vocation: VocationId | 'shared' | VocationId[];
  unlockLevel: number;
  manaCost: number;
  group: CooldownGroup;
  cooldown: number;
  groupCooldown: number;
  shape: SpellShape;
  element: ElementType;
  /** Base min/max damage or healing */
  minPower: number;
  maxPower: number;
  /** Scaling weight from Magic Level / Weapon skill */
  mlScaling: number;
  skillScaling: number;
  /** Radius in px (for radial/aoe_cursor), length in px (for cone/beam/projectile) */
  range: number;
  /** Half-angle in radians (cone) or half-width in px (beam) */
  spread: number;
  /** Optional multi-projectile fan count (e.g. Paladin Volley) */
  projectileCount?: number;
  /** Optional piercing projectile (passes through monsters) */
  piercing?: boolean;
  /** Optional custom knockback override */
  knockback?: number;
  /** Optional wall kind for tile_wall spells */
  wallKind?: 'magic_wall' | 'wild_growth';
  /** Optional status buff/debuff applied on target (or self if shape === 'self') */
  appliesStatus?: {
    type: StatusEffectType;
    duration: number;
    magnitude: number;
  };
  /** Optional self-buff applied even on offensive radial/cone spells */
  selfStatus?: {
    type: StatusEffectType;
    duration: number;
    magnitude: number;
  };
  /** Cleanses paralyze */
  cleansesParalyze?: boolean;
  /** Cleanses poison */
  cleansesPoison?: boolean;
  /** Optional rune item ID consumed on cast */
  runeItemId?: string;
  colorHex: string;
  glowHex: string;
  description: string;
}

export interface VocationDef {
  id: VocationId;
  name: string;
  promotedName: string;
  playableInSlice: boolean;
  tagline: string;
  baseHp: number;
  hpPerLevel: number;
  baseMana: number;
  manaPerLevel: number;
  baseSpeed: number;
  baseArmor: number;
  baseShieldDef: number;
  baseMeleeSkill: number;
  baseDistanceSkill: number;
  baseShieldingSkill: number;
  baseMagicLevel: number;
  autoAttack: {
    range: number;
    interval: number;
    minDamage: number;
    maxDamage: number;
    element: ElementType;
    isRanged: boolean;
    projectileSpeed?: number;
    manaCost?: number;
    cleaveTargets?: number;
  };
  startingWeaponId: string;
  startingShieldId?: string;
  startingArmorId: string;
  startingSpells: string[];
  accentColor: string;
}

export interface MonsterAttackDef {
  id: string;
  kind:
    | 'melee'
    | 'projectile'
    | 'fire_wave'
    | 'poison_field'
    | 'summon'
    | 'self_heal'
    | 'haste_burst'
    | 'mana_drain'
    | 'life_drain'
    | 'invisibility_blink';
  element: ElementType;
  minDamage: number;
  maxDamage: number;
  range: number;
  /** Half-angle radians for waves, or radius for fields */
  spread: number;
  cooldown: number;
  /** Telegraph warning duration in seconds before executing */
  telegraphDuration: number;
  summonMonsterId?: string;
  summonCount?: number;
  appliesStatus?: {
    type: StatusEffectType;
    duration: number;
    magnitude: number;
  };
}

export interface LootEntry {
  itemId: string;
  chance: number;
  minCount: number;
  maxCount: number;
}

export interface MonsterDef {
  id: string;
  name: string;
  tier: 1 | 2 | 3 | 4;
  isBoss?: boolean;
  preferredRange?: number;
  maxHp: number;
  speed: number;
  radius: number;
  spriteSize: 48 | 64 | 96;
  xp: number;
  goldMin: number;
  goldMax: number;
  /** Resistance multiplier: 0 = neutral, 0.25 = 25% resist, 1.0 = IMMUNE, -0.25 = 25% WEAK */
  resistances: Partial<Record<ElementType, number>>;
  attacks: MonsterAttackDef[];
  lootTable: LootEntry[];
  bloodType: 'red' | 'green' | 'fire';
  bodyColor: string;
  accentColor: string;
  raidAnnouncement?: string;
}

export type UniqueEffectId =
  | 'thornbound_demonplate'
  | 'executioners_cleaver'
  | 'bastion_of_the_martyr'
  | 'inferno_spellblade'
  | 'grimoire_of_blood_oaths'
  | 'mantle_of_chain_conduit'
  | 'whispering_caltrop_quiver'
  | 'dawnbreaker_spear'
  | 'inquisitors_aegis_buckler'
  | 'rod_of_the_blighted_grove'
  | 'shroud_of_the_plaguewalker'
  | 'chalice_of_eternal_winter';

export interface ItemDef {
  id: string;
  name: string;
  category: ItemCategory;
  rarity: ItemRarity;
  slot?: EquipmentSlot;
  /** Strict vocation allow-list; omitted = universal item usable by any vocation */
  vocationReq?: VocationId[];
  /** True for 2H bows/crossbows that can only pair with quiver offhands (never heavy shields) */
  isTwoHanded?: boolean;
  /** Semantic offhand sub-type for slot pairing & UI labeling */
  offhandKind?: 'shield' | 'quiver' | 'grimoire' | 'totem';
  /** True for build-defining class uniques with transformative passives + tradeoffs */
  isClassUnique?: boolean;
  uniqueEffectId?: UniqueEffectId;
  uniqueSummary?: string;
  uniqueTradeoff?: string;
  shopPrice: number;
  sellValue: number;
  description: string;
  colorHex: string;
  stats?: {
    armor?: number;
    shieldDef?: number;
    attackBonus?: number;
    speedBonus?: number;
    magicLevelBonus?: number;
    wandManaCost?: number;
    maxHpBonus?: number;
    maxManaBonus?: number;
    elementalOverride?: ElementType;
    /** Optional hybrid 50/50 elemental bonus split (never deals 0 to immune mobs!) */
    hybridElement?: ElementType;
    fireResist?: number;
    earthResist?: number;
    deathResist?: number;
    energyResist?: number;
    physicalResist?: number;
    /** Heavy plate/greatshield incurs -3 ML & +15% mana cost if worn by Sorcerer/Druid */
    heavyArmor?: boolean;
    manaRegenBonus?: number;
    hpRegenBonus?: number;
    preventsDrunk?: boolean;
    grantsStealth?: boolean;
    protectsLootOnDeath?: boolean;
    magicShieldOnEquip?: boolean;
  };
  consumable?: {
    hpRestore?: number;
    manaRestore?: number;
    foodDuration?: number;
    charges?: number;
  };
}

export interface UpgradeDef {
  id: string;
  name: string;
  description: string;
  vocation: VocationId | 'shared' | VocationId[];
  maxStacks: number;
  tag: 'offense' | 'defense' | 'utility' | 'mastery';
  /** Build-warping Golden Keystone Arcana (guaranteed at milestone levels 3, 6, 10, 14+) */
  isKeystone?: boolean;
}

export interface WavePhase {
  startTime: number;
  endTime: number;
  spawnInterval: number;
  maxAlive: number;
  weights: Array<{ monsterId: string; weight: number }>;
  announcement?: string;
}

export interface FloorDef {
  id: string;
  floorNumber: number;
  biome: BiomeId;
  name: string;
  subtitle: string;
  widthTiles: number;
  heightTiles: number;
  tileSize: number;
  durationSeconds: number;
  ambientDarkness: number;
  waves: WavePhase[];
  bossId: string;
  bossSpawnTime: number;
}

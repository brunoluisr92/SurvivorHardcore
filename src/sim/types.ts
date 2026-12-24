import type { GearInstance } from '../data/affixes';
import type { ActiveImbuement, ImbuementSlot } from '../data/forge';
import type { FallenHeroGrave } from '../data/graves';
import type { MasteryTierLevel } from '../data/masteries';
import type {
  AbyssalSealId,
  BlessingId,
  CooldownGroup,
  Direction4,
  ElementType,
  EquipmentSlot,
  StatusEffectType,
  UpgradeDef,
  Vec2,
  VocationId,
} from '../data/types';

export interface ActiveStatusEffect {
  type: StatusEffectType;
  remaining: number;
  magnitude: number;
  tickTimer: number;
}

export interface InventoryStack {
  itemId: string;
  count: number;
}

export interface PlayerState {
  vocationId: VocationId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facing: Direction4;
  aimAngle: number;
  level: number;
  xp: number;
  xpToNext: number;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  gold: number;
  foodTimer: number;
  foodRegenAccum: number;
  meleeSkill: number;
  distanceSkill: number;
  shieldingSkill: number;
  magicLevel: number;
  /** Number of melee hits blocked/received in current 1.0s defense cycle */
  shieldedHitsThisCycle: number;
  shieldCycleTimer: number;
  /** Timestamp timer for brief visual hit-flash */
  hitFlashTimer: number;
  /** True when the current hit flash was absorbed by Mana Shield (renders arcane-blue tint) */
  hitFlashMana?: boolean;
  /** Locked target monster ID (Battle List / click target) */
  lockedTargetId: number | null;
  autoAttackTimer: number;
  /** Cooldown group timers (exhaustion) */
  groupCooldowns: Record<CooldownGroup, number>;
  /** Per-spell cooldown timers */
  spellCooldowns: Record<string, number>;
  /** Unlocked spell IDs */
  unlockedSpells: string[];
  /** Equipped gear by slot */
  equipment: Partial<Record<EquipmentSlot, string>>;
  /** Rolled GearInstance objects backing equipped slots (Milestone 7.0A) */
  equippedInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
  /** Backpack items (potions, runes, food, extra rings/gear) */
  backpack: InventoryStack[];
  /** Rolled GearInstance drops carried in this run's backpack (Milestone 7.0A) */
  gearBackpack?: GearInstance[];
  /** Active buffs & ailments */
  statuses: ActiveStatusEffect[];
  /** Level-up upgrade stacks */
  upgradeStacks: Record<string, number>;
  /** Walk animation phase */
  animTimer: number;
  isMoving: boolean;
  /** Brief attack lunge recoil visual timer */
  attackRecoilTimer: number;
  /** Direction of the latest melee/spell attack for accurate forward lunge recoil */
  attackAngle: number;
  /** Weapon/spell-aware hero kinematic pose ('melee' lunge, 'ranged' recoil kickback, 'spin' 360 cleave, 'cast' raise) */
  attackAnimKind?: 'melee' | 'ranged' | 'spin' | 'cast';
  /** True when promoted (Elite Knight / Master Sorcerer / Royal Paladin / Elder Druid) */
  isPromoted: boolean;
  /** Active Temple Blessings carried into this expedition */
  activeBlessings: BlessingId[];
  /** Active stackable Abyssal Seal Contracts for this run */
  activeSeals: AbyssalSealId[];
  /** Active Blacksmith Vorak Runic Imbuements (normal runs only; never in Daily Gauntlet) */
  activeImbuements?: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  /** Permanent Lv.12 / Lv.16 / Lv.20 Vocation Masteries active on this hero */
  masteries?: Partial<Record<MasteryTierLevel, string>>;
  /** Carried Sanctified Reroll Tokens (purchased with Consecration Karma at Priestess Lyssa) */
  rerollTokens?: number;
  /** True when Blood Pact Frenzy Keystone is active (<40% HP trigger, >65% HP release) */
  bloodPactActive: boolean;
  /** 1-time Cheat-Death Spark granted by Blessing of the Phoenix */
  phoenixSparkAvailable: boolean;
  /** Brief post-Phoenix invulnerability timer */
  invulnTimer: number;
  /** Capped Arcane Shield barrier HP pool (Milestone 6.0A — finite barrier, no infinite mana-tank!) */
  arcaneBarrier: number;
  arcaneBarrierMax: number;
  arcaneBarrierDepleted?: boolean;
  /** Executioner's Cleaver 3-hit swing counter */
  cleaverHitCount?: number;
  /** Bastion of the Martyr Iron Wrath stacks (0..10) + decay timer */
  ironWrathStacks?: number;
  ironWrathTimer?: number;
  /** Shroud of the Plaguewalker step trail timer */
  plagueTrailTimer?: number;
  /** Inquisitor's Aegis-Buckler retribution ICD */
  retributionIcd?: number;
  /** Thornbound Demonplate bleed-nova ICD */
  thornsIcd?: number;
  /** Total monsters slain (used for Blood Bell kill gate & run summary) */
  killsThisFloor?: number;
}

export interface TelegraphState {
  attackId: string;
  kind:
    | 'melee'
    | 'fire_wave'
    | 'poison_field'
    | 'projectile'
    | 'summon'
    | 'haste_burst'
    | 'mana_drain'
    | 'life_drain'
    | 'invisibility_blink';
  remaining: number;
  duration: number;
  angle: number;
  targetX: number;
  targetY: number;
  range: number;
  spread: number;
  element: ElementType;
}

export type EliteAffix = 'vampiric' | 'molten' | 'hasted' | 'arcane_ward' | 'teleporter' | 'shielding';

export interface DelayedHazardEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  duration: number;
  damage: number;
  element: ElementType;
  label: string;
  /** Geometry shape for exact-edge Boss Phase II telegraphs (defaults to 'circle') */
  shape?: 'circle' | 'donut' | 'beam' | 'safe_nova';
  innerRadius?: number;
  angle?: number;
  length?: number;
  halfWidth?: number;
  /** Offset along beam ray from origin so melee 45° pockets around the boss remain strictly fair */
  startOffset?: number;
  /** When true, detonation leaves behind a burning magma pool */
  spawnMagmaPool?: boolean;
  /** When true (Floor -3 Basalt Magma Vent), eruption damages BOTH hero and non-fire monsters! */
  hitsMonsters?: boolean;
}

export interface MonsterEntity {
  id: number;
  defId: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  facing: Direction4;
  hp: number;
  maxHp: number;
  isBoss: boolean;
  hitFlashTimer: number;
  animTimer: number;
  /** Brief attack/cast pose timer for Boss dual-pose sprites & monster forward lunge! */
  attackAnimTimer?: number;
  attackAngle?: number;
  /** Non-null when this monster is a Cursed Chest Strongbox guardian tethered to prop.id */
  cursedChestId?: number;
  /** Non-null when this monster is an Enraged Fallen Hero Tombstone guardian tethered to prop.id */
  tombstonePropId?: number;
  /** Elite Affix Champion modifier (primary affix for legacy callers; full stack in eliteAffixes!) */
  eliteAffix?: EliteAffix;
  /** Stacked Elite Affixes (1 on Floors -1..-4, 2 on Depth -5..-7, 3 on Depth -8+) */
  eliteAffixes?: EliteAffix[];
  eliteShield?: number;
  eliteShieldMax?: number;
  eliteShieldDelay?: number;
  moltenTrailTimer?: number;
  /** Teleporter Elite blink countdown */
  teleportTimer?: number;
  /** Shielding Elite cycle timer (counts down to dome activation) & active 85% DR dome timer */
  shieldingTimer?: number;
  shieldingActiveTimer?: number;
  /** Covetous Treasure Goblin flags & escape countdown */
  isTreasureGoblin?: boolean;
  goblinAlerted?: boolean;
  goblinEscapeTimer?: number;
  goblinTrailTimer?: number;
  /** True when spawned by an active Abyssal Breach Tear */
  isBreachMob?: boolean;
  /** Raid Boss Phase (1 -> 2 Enrage at 50% HP!) */
  bossPhase?: 1 | 2;
  /** Brief 1.1s invulnerable roar window on Phase 2 transition */
  phaseInvulnTimer?: number;
  /** Cooldown until next signature Phase 2 telegraphed arena pattern */
  phasePatternCooldown?: number;
  /** Alternates Cross-Beam rotations & pattern variants */
  phasePatternStep?: number;
  /** True when spawned as a flanking Punisher pack member (curved pincer steering!) */
  flankAngleOffset?: number;
  /** Optional pack role tag for coordinated synergy AI */
  packRole?: 'anchor' | 'support' | 'punisher';
  /** Cooldown for Support ally-mend/haste cast */
  supportCastTimer?: number;
  attackCooldowns: Record<string, number>;
  telegraph: TelegraphState | null;
  statuses: ActiveStatusEffect[];
}

export interface MinionEntity {
  id: number;
  kind: 'blighted_treant';
  x: number;
  y: number;
  radius: number;
  hp: number;
  maxHp: number;
  remaining: number;
  attackTimer: number;
  damage: number;
  facing: Direction4;
}

export type DungeonPropKind =
  | 'barrel'
  | 'oil_cask'
  | 'cursed_chest'
  | 'tombstone'
  | 'shrine_heal'
  | 'shrine_mana'
  | 'shrine_fury'
  | 'waygate'
  | 'boss_bell'
  | 'crypt_brazier'
  | 'abyssal_sigil'
  | 'descent_shrine'
  | 'blood_seal'
  | 'breach_tear';

export interface DungeonPropEntity {
  id: number;
  kind: DungeonPropKind;
  x: number;
  y: number;
  radius: number;
  /** Barrels break in 1 hit; chests/shrines/tombstones track state */
  state: 'intact' | 'active_ambush' | 'used' | 'destroyed';
  /** Number of living ambush guardians remaining for an active Cursed Chest or Tombstone */
  guardiansRemaining: number;
  /** Stand-to-unseal channel progress [0..1] for laptop zero-click Cursed Chest / Tombstone opening */
  channelProgress?: number;
  /** Attached Fallen Hero Grave metadata when kind === 'tombstone' */
  grave?: FallenHeroGrave;
  /** True after player chooses to Consecrate this Tombstone (swaps sprite to golden halo!) */
  consecrated?: boolean;
  label: string;
}

export interface ProjectileEntity {
  id: number;
  owner: 'player' | 'monster';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  element: ElementType;
  remainingDist: number;
  colorHex: string;
  glowHex: string;
  kind: 'bolt' | 'weapon_throw' | 'sd' | 'fireball' | 'arrow';
  piercing?: boolean;
  hitIds?: number[];
  /** Shared volley cast ID to attenuate 2nd/3rd arrows hitting the same target */
  volleyCastId?: number;
  /** Optional secondary hybrid 70/30 element for elemental weapons */
  hybridElement?: ElementType;
  /** True when rolled as a critical strike (e.g. Royal Paladin passive) */
  crit?: boolean;
  /** True when this projectile was already spawned by Sanctified Ricochet */
  ricochetDone?: boolean;
  /** Exact attacker label for clear death attribution (e.g. "Dragon's Fireball") */
  sourceName?: string;
  appliesStatus?: { type: StatusEffectType; duration: number; magnitude: number };
}

export interface GroundFieldEntity {
  id: number;
  owner: 'player' | 'monster';
  x: number;
  y: number;
  radius: number;
  element: ElementType;
  damagePerTick: number;
  tickInterval: number;
  tickTimer: number;
  remaining: number;
  /** Special player-created unique ground effects */
  kind?: 'hazard' | 'caltrop_mine' | 'holy_ground' | 'plague_trail';
  appliesStatus?: { type: StatusEffectType; duration: number; magnitude: number };
}

export interface CorpseEntity {
  id: number;
  monsterDefId: string;
  x: number;
  y: number;
  age: number;
  maxAge: number;
  bloodType: 'red' | 'green' | 'fire';
  bodyColor: string;
}

export interface LootDropEntity {
  id: number;
  x: number;
  y: number;
  itemId: string;
  count: number;
  isGold: boolean;
  isRare: boolean;
  age: number;
  colorHex: string;
  label: string;
  /** Rolled GearInstance attached to equipment drops (Milestone 7.0A) */
  gearInstance?: GearInstance;
}

export interface InputFrame {
  moveX: number;
  moveY: number;
  aimWorldX: number;
  aimWorldY: number;
  /** Actions triggered on this tick (spell IDs, 'use_hp_potion', 'use_mp_potion', 'quick_swap_ring') */
  actions: string[];
  /** Optional target lock click/tap in world coordinates */
  clickTarget?: Vec2;
  /** Cycle locked target (TAB key / Mobile Cycle button) */
  cycleTarget?: boolean;
  /** Interact with nearest Cursed Chest or Buff Shrine ([T] key) */
  interactProp?: boolean;
  /** When true (e.g. mobile press-and-drag skill aim), bypass locked-target snapping and honor aimWorldX/Y strictly */
  manualAimOverride?: boolean;
  /** True when desktop mouse cursor was actively moved recently (enables Hybrid ARPG cursor aim on waves/beams/AoEs!) */
  mouseAimActive?: boolean;
  /** Optional per-action aim override when released from mobile drag-aim */
  actionAimOverrides?: Record<string, { x: number; y: number; manual: boolean }>;
}

export interface BufferedAction {
  actionId: string;
  remaining: number;
  overrideAim?: { x: number; y: number; manual: boolean };
}

export type RunPhase =
  | 'playing'
  | 'level_up'
  | 'vocation_awakening'
  | 'tombstone_choice'
  | 'shrine'
  | 'pinnacle_reward'
  | 'dead'
  | 'extracted';

export interface GreedAltarState {
  active: boolean;
  completed: boolean;
  centerX: number;
  centerY: number;
  radius: number;
  maxRadius: number;
  remaining: number;
  duration: number;
  waveTimer: number;
  burnTickTimer: number;
}

export interface BreachEventState {
  active: boolean;
  completed: boolean;
  centerX: number;
  centerY: number;
  radius: number;
  maxRadius: number;
  remaining: number;
  duration: number;
  kills: number;
  tier: 1 | 2 | 3 | 4;
  spawnTimer: number;
}

export type SimEvent =
  | {
      type: 'spell_cast';
      spellId: string;
      shout: string;
      x: number;
      y: number;
      aimAngle: number;
      targetX: number;
      targetY: number;
      shape: string;
      range: number;
      spread: number;
      colorHex: string;
      glowHex: string;
      heavy: boolean;
      element: ElementType;
    }
  | {
      type: 'damage_dealt';
      target: 'player' | 'monster';
      targetId: number;
      x: number;
      y: number;
      amount: number;
      element: ElementType;
      immune?: boolean;
      invulnerable?: boolean;
      manaAbsorbed?: boolean;
      crit?: boolean;
    }
  | {
      type: 'heal';
      target: 'player' | 'monster';
      x: number;
      y: number;
      amount: number;
    }
  | { type: 'shield_blocked'; x: number; y: number }
  | { type: 'shield_broken'; x: number; y: number }
  | { type: 'armor_spark'; x: number; y: number }
  | { type: 'magic_shield_shattered'; x: number; y: number }
  | { type: 'mana_drained'; x: number; y: number; amount: number; sourceName: string }
  | {
      type: 'monster_wave_fired';
      x: number;
      y: number;
      angle: number;
      range: number;
      spread: number;
      element: ElementType;
    }
  | {
      type: 'auto_attack';
      kind: 'melee' | 'arrow' | 'bolt';
      x: number;
      y: number;
      angle: number;
      range: number;
      element: ElementType;
      cleave?: boolean;
      crit?: boolean;
    }
  | {
      type: 'telegraph_started';
      kind: TelegraphState['kind'];
      x: number;
      y: number;
      element: ElementType;
      isBoss: boolean;
    }
  | { type: 'monster_vanished'; x: number; y: number; toX: number; toY: number }
  | {
      type: 'monster_killed';
      monsterDefId: string;
      x: number;
      y: number;
      isBoss: boolean;
      bloodType: 'red' | 'green' | 'fire';
    }
  | { type: 'loot_dropped'; itemId: string; isRare: boolean; x: number; y: number }
  | { type: 'potion_used'; kind: 'hp' | 'mp'; x: number; y: number; amount: number }
  | { type: 'loot_collected'; itemId: string; label: string; count: number; isRare: boolean; x: number; y: number }
  | { type: 'server_log'; tone: 'loot' | 'raid' | 'system' | 'danger'; text: string }
  | { type: 'level_up'; level: number; choices: UpgradeDef[] }
  | { type: 'boss_spawned'; monsterId: string; name: string; announcement: string }
  | { type: 'boss_phase2'; monsterId: string; name: string; x: number; y: number }
  | {
      type: 'boss_pattern_fired';
      pattern: 'cross_beams' | 'death_ring' | 'magma_salvo' | 'safe_nova';
      x: number;
      y: number;
      element: ElementType;
    }
  | { type: 'elite_spawned'; monsterId: number; name: string; affix: EliteAffix; x: number; y: number }
  | {
      type: 'molten_explosion';
      x: number;
      y: number;
      radius: number;
      shape?: 'circle' | 'donut' | 'beam' | 'safe_nova';
      element?: ElementType;
      innerRadius?: number;
      angle?: number;
      length?: number;
      startOffset?: number;
    }
  | { type: 'floor_cleared'; floorNumber: number }
  | { type: 'prop_destroyed'; kind: DungeonPropKind; x: number; y: number }
  | { type: 'prop_activated'; kind: DungeonPropKind; x: number; y: number; label: string }
  | { type: 'cursed_chest_unlocked'; x: number; y: number }
  | {
      type: 'tombstone_resolved';
      choice: 'plunder' | 'consecrate';
      heroName: string;
      x: number;
      y: number;
    }
  | {
      type: 'keystone_proc';
      keystoneId: string;
      name: string;
      x: number;
      y: number;
      colorHex: string;
      range?: number;
    }
  | {
      type: 'cast_failed';
      reason: 'no_mana' | 'exhausted' | 'no_rune' | 'guarded' | 'blocked';
      x: number;
      y: number;
      label: string;
    }
  | { type: 'ring_swapped'; itemId: string; label: string; x: number; y: number }
  | { type: 'waygate_opened'; x: number; y: number }
  | { type: 'wave_surge'; waveIndex: number; label: string; x: number; y: number }
  | { type: 'player_died'; killerName: string; protectedByAoL: boolean };

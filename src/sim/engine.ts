import {
  computeDropItemLevel,
  getGearInstanceScore,
  rollGearInstance,
  type CraftingOrbId,
  type GearInstance,
} from '../data/affixes';
import {
  computeAtlasModifiers,
  sanitizeAtlasNodes,
  type AtlasModifiers,
  type AtlasNodeId,
} from '../data/atlas';
import { getBestiaryRareLootMult } from '../data/bestiary';
import { getWaypointStartLevel } from '../data/blessings';
import { buildPinnacleFloorDef } from '../data/endgame';
import { getFloorDef } from '../data/floors';
import {
  getBossEmberDropCount,
  type ActiveImbuement,
  type ImbuementSlot,
} from '../data/forge';
import {
  buildPaceSetterGhosts,
  computeGauntletScore,
  getDailyGauntletSpec,
  getGauntletTierForScore,
  type HauntedGhostTrail,
} from '../data/gauntlet';
import type { FallenHeroGrave } from '../data/graves';
import { canVocationEquip, getClassUniqueIds, getItemDef, pickSmartBiasedRelic } from '../data/items';
import type { MasteryTierLevel } from '../data/masteries';
import { getMonsterDef } from '../data/monsters';
import { computeSealModifiers, sanitizeSeals } from '../data/seals';
import { SPELLS } from '../data/spells';
import type {
  AbyssalSealId,
  BlessingId,
  ChosenVocationId,
  Direction4,
  EquipmentSlot,
  FloorDef,
  PinnacleMode,
  UpgradeDef,
  VocationId,
} from '../data/types';
import { UPGRADES } from '../data/upgrades';
import { getVocationDef } from '../data/vocations';
import {
  addBackpackItem,
  consumeBackpackItem,
  tryCastSpell,
  tryQuickSwapRing,
  tryUsePotion,
} from './casting';
import {
  applyDamageToMonster,
  applyDamageToPlayer,
  applyManaDrainToPlayer,
  applyStatus,
  computePlayerStats,
  evaluateDiagonalDuelist,
  hasEliteAffix,
  hasStatus,
  removeStatus,
} from './combat';
import { DungeonMap } from './mapGrid';
import { GhostRecorder } from './ghosts';
import {
  handleCursedGuardianKilled,
  handleTombstoneGuardianKilled,
  spawnBossBell,
  spawnCinderLabyrinthSeals,
  spawnCrackedWaygate,
  spawnDescentShrine,
  spawnFloorProps,
  tryBreakBarrelsInArea,
  tryInteractNearestProp,
  tryInteractPropAtWorld,
  updatePropProximityInteractions,
} from './props';
import { SeededRng } from './rng';
import { SpatialHash } from './spatialHash';
import type {
  BreachEventState,
  BufferedAction,
  CorpseEntity,
  DelayedHazardEntity,
  DungeonPropEntity,
  EliteAffix,
  GreedAltarState,
  GroundFieldEntity,
  InputFrame,
  InventoryStack,
  LootDropEntity,
  MinionEntity,
  MonsterEntity,
  PlayerState,
  ProjectileEntity,
  RunPhase,
  SimEvent,
} from './types';

export const FIXED_DT = 1 / 60;
const INPUT_BUFFER_WINDOW = 0.1; // 100ms Tibia exhaustion input buffer
const PLAYER_RADIUS = 13;

export interface RunStartOptions {
  vocationId: VocationId;
  seed?: number;
  floorNumber?: number;
  carriedEquipment?: Partial<Record<EquipmentSlot, string>>;
  /** Rolled GearInstance objects staged for this expedition (Milestone 7.0A) */
  carriedGearInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
  carriedBackpack?: InventoryStack[];
  startingGold?: number;
  startingLevel?: number;
  startingXp?: number;
  startingSkills?: {
    meleeSkill: number;
    distanceSkill: number;
    shieldingSkill: number;
    magicLevel: number;
  };
  isPromoted?: boolean;
  activeBlessings?: BlessingId[];
  /** Optional 0–3 stackable Abyssal Seal Contracts selected at Stairs / Shrine */
  activeSeals?: AbyssalSealId[];
  /** Active Blacksmith Vorak Runic Imbuements (ignored in Daily Gauntlet for pure skill parity!) */
  activeImbuements?: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  /** Permanent Lv.12 / Lv.16 / Lv.20 Vocation Masteries selected at Oracle Altar */
  masteries?: Partial<Record<MasteryTierLevel, string>>;
  /** Carried Sanctified Reroll Tokens (purchased with Consecration Karma) */
  rerollTokens?: number;
  /** Existing account Bestiary kill counts (for live Tier II/III Charm bonuses!) */
  bestiaryKills?: Record<string, number>;
  /** Local + online Fallen Hero Graves eligible to spawn as Tombstones */
  availableGraves?: FallenHeroGrave[];
  /** Account Consecration Karma (15+ grants +5% Shrine Heal efficacy) */
  consecrationKarma?: number;
  /** Daily Seeded Sunken Gauntlet metadata (enables scoring, Ghost recording & playback) */
  gauntletMeta?: {
    dateKey: string;
    seedCode: string;
    title: string;
    isOfficial: boolean;
    startingFloor: number;
  };
  /** Up to 3 Haunted Ghost trails to display inside a Daily Sunken Gauntlet run */
  hauntedGhosts?: HauntedGhostTrail[];
  /** True when entering the currently Rotating Terrorized Biome (+45% Unique & Key odds, scaled threat!) */
  terrorized?: boolean;
  /** Optional Pinnacle Quest Portal mode ('demon_crucible' or 'cinder_labyrinth') */
  pinnacleMode?: PinnacleMode;
  /** Account-wide allocated Abyssal Atlas Tree nodes (disabled in Daily Gauntlet for parity) */
  atlasNodes?: AtlasNodeId[];
}

export function computeXpToNext(level: number, vocationId: VocationId): number {
  if (vocationId === 'adventurer' && level < 8) {
    // Classic Rookgaard pacing: snappy Lv.1->2 (90 XP) ramping to ~2,281 cum XP for Lv.8 (1–2 Floor -1 hunts)
    return Math.round(90 * Math.pow(1.42, Math.max(0, level - 1)));
  }
  if (level <= 1) return 100;
  return Math.round(135 * Math.pow(1.35, level - 1));
}

export interface RunSummary {
  vocationId: VocationId;
  level: number;
  expeditionRank?: number;
  delveStreak?: number;
  elapsedSeconds: number;
  kills: number;
  gold: number;
  floorNumber: number;
  bossDefeated: boolean;
  killerName?: string;
  protectedByAoL?: boolean;
}

function vectorToDirection4(dx: number, dy: number, fallback: Direction4): Direction4 {
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return fallback;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class GameSimulation {
  readonly rng: SeededRng;
  floor: FloorDef;
  map: DungeonMap;
  readonly spatialHash = new SpatialHash<MonsterEntity>(64);

  player: PlayerState;
  monsters: MonsterEntity[] = [];
  minions: MinionEntity[] = [];
  projectiles: ProjectileEntity[] = [];
  groundFields: GroundFieldEntity[] = [];
  delayedHazards: DelayedHazardEntity[] = [];
  corpses: CorpseEntity[] = [];
  lootDrops: LootDropEntity[] = [];
  props: DungeonPropEntity[] = [];

  phase: RunPhase = 'playing';
  elapsedTime = 0;
  floorTime = 0;
  totalKills = 0;
  bossSpawned = false;
  bossDefeated = false;
  expeditionRank = 1;
  expeditionXp = 0;
  expeditionXpToNext = 95;
  delveStreak = 0;
  pendingUpgradeChoices: UpgradeDef[] = [];
  lastLevelUnlockedSpells: string[] = [];
  lastLevelHpGain = 0;
  lastLevelManaGain = 0;
  killerName = '';
  protectedByAoL = false;
  /** Rotating Terrorized Biome state for this run */
  isTerrorized = false;
  /** Active Pinnacle Quest Portal mode (if any) */
  pinnacleMode?: PinnacleMode;
  pinnacleCleared?: PinnacleMode;
  abyssalKeysEarned = 0;
  labyrinthSealsLit = 0;
  /** 3 Build-Defining Class Uniques offered upon clearing The Demon Crucible */
  pinnacleRewardChoices: string[] = [];
  /** Double-or-Nothing Ultimatum Extraction Greed Altar state */
  greedAltar: GreedAltarState = {
    active: false,
    completed: false,
    centerX: 0,
    centerY: 0,
    radius: 260,
    maxRadius: 260,
    remaining: 0,
    duration: 35,
    waveTimer: 0,
    burnTickTimer: 0,
  };
  /** Optional Abyssal Breach Tear expanding void encounter (Milestone 7.0B) */
  breachEvent: BreachEventState = {
    active: false,
    completed: false,
    centerX: 0,
    centerY: 0,
    radius: 120,
    maxRadius: 260,
    remaining: 0,
    duration: 20,
    kills: 0,
    tier: 1,
    spawnTimer: 0,
  };
  /** Account-wide Abyssal Atlas Tree nodes & computed modifiers (Milestone 7.0B) */
  atlasNodes: AtlasNodeId[] = [];
  atlasMods: AtlasModifiers = computeAtlasModifiers([]);
  goblinSpawnedThisFloor = false;
  private goblinCheckTimer = 24;
  twinBossActive = false;
  private backspawnTimer = 25;

  private waveSpawnTimer = 0.6;
  private eliteSpawnTimer = 32;
  private lastWavePhaseIdx = -1;
  private surgesTriggered = 0;
  private bossBellSpawned = false;
  private waygateSpawned = false;
  private magmaVentTimer = 10.5;
  readonly summonRifts: Array<{
    id: number;
    x: number;
    y: number;
    monsterId: string;
    remaining: number;
    duration: number;
  }> = [];
  private actionBuffer: BufferedAction[] = [];
  private events: SimEvent[] = [];
  private nextEntityId = 1;
  private nextVolleyCastId = 1;
  private volleyHits = new Map<number, Set<number>>();
  private lastCastFailTime = -10;
  private briarHealCooldown = 0;
  stormConduitCooldown = 0;
  bastionRiposteCooldown = 0;
  diagonalDuelistCooldown = 0;
  shieldedAttackerIds = new Set<number>();
  private pendingBossOrbs: Array<{
    remaining: number;
    x: number;
    y: number;
    radius: number;
    offset: number;
    bossName: string;
  }> = [];
  private frostShatterDepth = 0;
  activeSeals: AbyssalSealId[] = [];
  availableGraves: FallenHeroGrave[] = [];
  consecrationKarma = 0;
  consecratedThisRun = 0;
  bossEmbersEarned = 0;
  /** Crafting Orbs dropped during this expedition (Milestone 7.0A) */
  orbsEarned: Record<CraftingOrbId, number> = {
    chaos_orb: 0,
    exalt_orb: 0,
    corruption_orb: 0,
  };
  consecratedRemoteGraves: FallenHeroGrave[] = [];
  pendingTombstonePropId: number | null = null;
  readonly gauntletMeta: RunStartOptions['gauntletMeta'];
  readonly hauntedGhosts: HauntedGhostTrail[] = [];
  readonly ghostRecorder = new GhostRecorder();
  private initialBestiaryKills: Record<string, number> = {};
  readonly runBestiaryKills: Record<string, number> = {};
  readonly runDiscoveredRelics = new Set<string>();
  /** Toggleable Smart Auto-Lock Nearest (synced from Pause Settings) */
  autoLockTarget = true;
  private manualUnlockTimer = 0;
  private queryScratch: MonsterEntity[] = [];

  constructor(options: RunStartOptions) {
    this.rng = new SeededRng(options.seed ?? (Date.now() & 0xffffffff));
    this.initialBestiaryKills = { ...(options.bestiaryKills ?? {}) };
    this.availableGraves = [...(options.availableGraves ?? [])];
    this.consecrationKarma = Math.max(0, Math.floor(options.consecrationKarma ?? 0));
    this.gauntletMeta = options.gauntletMeta ? { ...options.gauntletMeta } : undefined;
    this.activeSeals = sanitizeSeals(options.activeSeals);
    this.atlasNodes = options.gauntletMeta ? [] : sanitizeAtlasNodes(options.atlasNodes);
    this.atlasMods = computeAtlasModifiers(this.atlasNodes);
    this.isTerrorized = Boolean(options.terrorized) && !options.gauntletMeta && !options.pinnacleMode;
    this.pinnacleMode = options.pinnacleMode;
    const sealMods = computeSealModifiers(this.activeSeals);
    this.floor = options.pinnacleMode
      ? buildPinnacleFloorDef(options.pinnacleMode)
      : getFloorDef(options.floorNumber ?? 1);
    this.backspawnTimer =
      options.pinnacleMode === 'cinder_labyrinth'
        ? 20
        : sealMods.backspawnInterval > 0
          ? sealMods.backspawnInterval
          : 25;
    const mapSeed = this.rng.int(1, 0x7fffffff);
    this.map = new DungeonMap(this.floor, mapSeed);
    this.eliteSpawnTimer =
      (this.floor.floorNumber >= 3 ? 28 : 34) / (sealMods.eliteRateMult * this.atlasMods.eliteRateMult);

    const voc = getVocationDef(options.vocationId);
    const center = this.map.getCenterPx();

    const defaultEquip: Partial<Record<EquipmentSlot, string>> = {
      weapon: voc.startingWeaponId,
      armor: voc.startingArmorId,
      ...(voc.startingShieldId ? { shield: voc.startingShieldId } : {}),
    };
    const equippedInstances: Partial<Record<EquipmentSlot, GearInstance>> = {};
    const rejectedCarriedGear: string[] = [];
    const rejectedGearInstances: GearInstance[] = [];
    if (options.carriedEquipment || options.carriedGearInstances) {
      // Apply weapon first so 2H bow/crossbow vs shield validation works deterministically
      const slotOrder: EquipmentSlot[] = ['weapon', 'armor', 'shield', 'boots', 'ring', 'amulet'];
      for (const slot of slotOrder) {
        const inst = options.carriedGearInstances?.[slot];
        const itemId = inst?.itemId ?? options.carriedEquipment?.[slot];
        if (!itemId) continue;
        if (canVocationEquip(options.vocationId, itemId, defaultEquip).ok) {
          defaultEquip[slot] = itemId;
          if (inst) {
            equippedInstances[slot] = { ...inst, affixes: inst.affixes.map((a) => ({ ...a })) };
          }
          if (slot === 'weapon' && getItemDef(itemId)?.isTwoHanded && defaultEquip.shield) {
            const shDef = getItemDef(defaultEquip.shield);
            if (shDef?.offhandKind === 'shield') {
              delete defaultEquip.shield;
              delete equippedInstances.shield;
            }
          }
        } else {
          rejectedCarriedGear.push(itemId);
          if (inst) rejectedGearInstances.push({ ...inst, affixes: inst.affixes.map((a) => ({ ...a })) });
        }
      }
    }

    const starterBackpack: InventoryStack[] = [
      { itemId: 'health_potion', count: 4 },
      {
        itemId: 'mana_potion',
        count:
          options.vocationId === 'sorcerer' || options.vocationId === 'druid'
            ? 5
            : options.vocationId === 'paladin'
              ? 4
              : 3,
      },
      { itemId: 'rune_fireball', count: 2 },
      { itemId: 'rune_barrier', count: 2 },
    ];

    if (options.carriedBackpack) {
      for (const stack of options.carriedBackpack) {
        const existing = starterBackpack.find((s) => s.itemId === stack.itemId);
        if (existing) existing.count += stack.count;
        else starterBackpack.push({ ...stack });
      }
    }
    for (const rejId of rejectedCarriedGear) {
      const existing = starterBackpack.find((s) => s.itemId === rejId);
      if (existing) existing.count += 1;
      else starterBackpack.push({ itemId: rejId, count: 1 });
    }

    const startFloor = Math.max(1, options.floorNumber ?? 1);
    const startLevel = Math.max(getWaypointStartLevel(startFloor), options.startingLevel ?? 1);
    const activeBlessings: BlessingId[] = [...(options.activeBlessings ?? [])];
    // Scale Expedition Rank XP threshold to floor tier so Floor -4 doesn't dump 12 Arcana in 25 seconds!
    this.expeditionXpToNext = Math.round(95 * (1 + (startFloor - 1) * 0.95));

    // Unlock baseline spells for Waypoint or Persistent Character starts
    const initialUnlocked = [...voc.startingSpells];
    if (startLevel > 1) {
      for (const spell of Object.values(SPELLS)) {
        const matchesVoc =
          spell.vocation === options.vocationId ||
          spell.vocation === 'shared' ||
          (Array.isArray(spell.vocation) && spell.vocation.includes(options.vocationId));
        if (
          matchesVoc &&
          !spell.runeItemId &&
          spell.unlockLevel <= startLevel &&
          !initialUnlocked.includes(spell.id)
        ) {
          initialUnlocked.push(spell.id);
        }
      }
    }

    // Milestone 6.0A: Removed unconditional 3/5/7 free Arcana handout for over-leveled heroes!
    // Only grant modest catch-up stacks (1-2) if entering below floor par level (e.g. fresh Daily Gauntlet).
    const waypointUpgrades: Record<string, number> = {};
    const heroPassedLevel = options.startingLevel ?? 1;
    if (startFloor >= 2 && heroPassedLevel < getWaypointStartLevel(startFloor)) {
      const stacks = startFloor >= 3 ? 2 : 1;
      const classOrder: Record<VocationId, string[]> = {
        adventurer: ['vitality_boost', 'exhaust_discipline'],
        knight: ['cleave_reach', 'skill_melee'],
        sorcerer: ['wave_mastery', 'magic_level_up'],
        paladin: ['skill_distance', 'holy_fervor'],
        druid: ['frost_mastery', 'druid_ml'],
      };
      const picks = classOrder[options.vocationId];
      for (let i = 0; i < stacks; i++) {
        const id = picks[i % picks.length]!;
        waypointUpgrades[id] = (waypointUpgrades[id] ?? 0) + 1;
      }
    }

    const xpToNext = computeXpToNext(startLevel, options.vocationId);
    const startXp = Math.max(0, Math.min(xpToNext - 1, Math.round(options.startingXp ?? 0)));

    this.player = {
      vocationId: options.vocationId,
      x: center.x,
      y: center.y,
      vx: 0,
      vy: 0,
      radius: PLAYER_RADIUS,
      facing: 'down',
      aimAngle: Math.PI / 2,
      level: startLevel,
      xp: startXp,
      xpToNext,
      hp: voc.baseHp,
      maxHp: voc.baseHp,
      mana: voc.baseMana,
      maxMana: voc.baseMana,
      gold: options.startingGold ?? 0,
      foodTimer: 45, // Start fed for 45s
      foodRegenAccum: 0,
      meleeSkill: options.startingSkills?.meleeSkill ?? voc.baseMeleeSkill + (startLevel - 1) * 1.5,
      distanceSkill:
        options.startingSkills?.distanceSkill ?? voc.baseDistanceSkill + (startLevel - 1) * 1.5,
      shieldingSkill:
        options.startingSkills?.shieldingSkill ?? voc.baseShieldingSkill + (startLevel - 1) * 1.2,
      magicLevel: options.startingSkills?.magicLevel ?? voc.baseMagicLevel + (startLevel - 1) * 1.4,
      shieldedHitsThisCycle: 0,
      shieldCycleTimer: 1.0,
      hitFlashTimer: 0,
      lockedTargetId: null,
      autoAttackTimer: 0.35,
      groupCooldowns: { attack: 0, healing: 0, support: 0, potion: 0 },
      spellCooldowns: {},
      unlockedSpells: initialUnlocked,
      equipment: defaultEquip,
      equippedInstances,
      backpack: starterBackpack,
      gearBackpack: rejectedGearInstances,
      statuses: [],
      upgradeStacks: waypointUpgrades,
      animTimer: 0,
      isMoving: false,
      attackRecoilTimer: 0,
      attackAngle: Math.PI / 2,
      isPromoted: options.vocationId !== 'adventurer' && Boolean(options.isPromoted),
      activeBlessings,
      activeSeals: [...this.activeSeals],
      activeImbuements: this.gauntletMeta ? {} : { ...(options.activeImbuements ?? {}) },
      masteries: this.gauntletMeta ? {} : { ...(options.masteries ?? {}) },
      rerollTokens: Math.max(0, Math.floor(options.rerollTokens ?? 0)),
      bloodPactActive: false,
      phoenixSparkAvailable: activeBlessings.includes('phoenix'),
      invulnTimer: 0,
      arcaneBarrier: 0,
      arcaneBarrierMax: 0,
      cleaverHitCount: 0,
      ironWrathStacks: 0,
      ironWrathTimer: 0,
      plagueTrailTimer: 0,
      retributionIcd: 0,
      thornsIcd: 0,
      killsThisFloor: 0,
    };

    // Sync initial derived max HP/Mana (in case Depot gear was brought in!)
    const initialStats = computePlayerStats(this.player);
    this.player.maxHp = initialStats.maxHp;
    this.player.hp = initialStats.maxHp;
    this.player.maxMana = initialStats.maxMana;
    this.player.mana = initialStats.maxMana;
    this.player.arcaneBarrierMax = initialStats.arcaneBarrierCap;
    this.player.arcaneBarrier = initialStats.hasEquipmentMagicShield ? initialStats.arcaneBarrierCap : 0;

    if (this.pinnacleMode === 'demon_crucible') {
      // Handcrafted 6x6 Killbox: immediately awaken 4 Abyssal Demon Lords at the 4 corners!
      this.bossSpawned = true;
      const anchors = this.map.spawnAnchors;
      for (let i = 0; i < 4; i++) {
        const pt = anchors[i % anchors.length] ?? center;
        const lord = this.spawnMonster('abyssal_overlord', pt.x, pt.y);
        lord.maxHp = Math.round(lord.maxHp * 0.42);
        lord.hp = lord.maxHp;
        lord.phasePatternCooldown = 3.2 + i * 1.1;
      }
      this.emit({
        type: 'boss_spawned',
        monsterId: 'abyssal_overlord',
        name: 'FOUR ABYSSAL DEMON LORDS',
        announcement: 'THE DEMON CRUCIBLE SEALS SHUT! Slay all 4 Demon Lords inside the 6×6 iron killbox!',
      });
    } else if (this.pinnacleMode === 'cinder_labyrinth') {
      spawnFloorProps(this);
      spawnCinderLabyrinthSeals(this);
    } else {
      spawnFloorProps(this);
    }

    // Populate up to 3 Haunted Ghosts in Daily Sunken Gauntlet (online/personal + deterministic Ashgate pace-setters!)
    if (this.gauntletMeta) {
      const provided = (options.hauntedGhosts ?? []).filter((g) => g.samples.length > 1);
      for (const g of provided.slice(0, 3)) {
        this.hauntedGhosts.push(g);
      }
      if (this.hauntedGhosts.length < 3) {
        const spec = getDailyGauntletSpec(this.gauntletMeta.dateKey);
        const paceSetters = buildPaceSetterGhosts(spec, center.x, center.y).map((ps) => ({
          ...ps,
          samples: ps.samples.map((s) => {
            const pt = this.map.snapToOpenPosition(s.x, s.y, 12);
            return { ...s, x: Math.round(pt.x), y: Math.round(pt.y) };
          }),
        }));
        for (const ps of paceSetters) {
          if (this.hauntedGhosts.length >= 3) break;
          if (!this.hauntedGhosts.some((g) => g.id === ps.id)) {
            this.hauntedGhosts.push(ps);
          }
        }
      }
    }
  }

  getGauntletScore(): number {
    if (!this.gauntletMeta) return 0;
    return computeGauntletScore({
      kills: this.totalKills,
      gold: this.player.gold,
      floorNumber: this.floor.floorNumber,
      startingFloor: this.gauntletMeta.startingFloor,
      bossDefeated: this.bossDefeated,
      extracted: this.phase === 'extracted',
      elapsedSeconds: this.elapsedTime,
    });
  }

  buildRecordedGhost(heroName: string): HauntedGhostTrail {
    const score = this.getGauntletScore();
    const voc: ChosenVocationId =
      this.player.vocationId === 'adventurer' ? 'knight' : this.player.vocationId;
    return this.ghostRecorder.buildTrail({
      id: `pb_${this.gauntletMeta?.dateKey ?? 'run'}_${Date.now()}`,
      heroName,
      vocationId: voc,
      score,
      tier: getGauntletTierForScore(score),
      isPersonalBest: true,
      diedAt:
        this.phase === 'dead'
          ? {
              x: Math.round(this.player.x),
              y: Math.round(this.player.y),
              floor: this.floor.floorNumber,
              killerName: this.killerName || 'Catacombs',
              t: Number(this.elapsedTime.toFixed(2)),
            }
          : undefined,
    });
  }

  allocateEntityId(): number {
    return this.nextEntityId++;
  }

  spawnLootDrop(
    x: number,
    y: number,
    itemId: string,
    count: number,
    isGold: boolean,
    opts?: { gearInstance?: GearInstance; itemLevel?: number; isBoss?: boolean; isElite?: boolean },
  ): void {
    if (isGold) {
      const nearbyGold = this.lootDrops.find((d) => d.isGold && Math.hypot(d.x - x, d.y - y) <= 28);
      if (nearbyGold) {
        nearbyGold.count += count;
        nearbyGold.label = `${nearbyGold.count} gp`;
        nearbyGold.age = 0;
        return;
      }
      this.lootDrops.push({
        id: this.nextEntityId++,
        x,
        y,
        itemId: 'gold',
        count,
        isGold: true,
        isRare: false,
        age: 0,
        colorHex: '#F0C75E',
        label: `${count} gp`,
      });
      return;
    }
    const def = getItemDef(itemId);
    if (!def) return;
    const isRare = def.rarity === 'rare' || def.rarity === 'epic' || def.rarity === 'legendary';
    const gearInstance =
      def.category === 'equipment'
        ? (opts?.gearInstance ??
          rollGearInstance(
            def.id,
            opts?.itemLevel ??
              computeDropItemLevel(this.floor.floorNumber, {
                isBoss: opts?.isBoss,
                isElite: opts?.isElite,
                isTerrorized: this.isTerrorized,
              }),
            () => this.rng.next(),
          ))
        : undefined;
    this.lootDrops.push({
      id: this.nextEntityId++,
      x,
      y,
      itemId: def.id,
      count,
      isGold: false,
      isRare,
      age: 0,
      colorHex: def.colorHex,
      label: def.name,
      ...(gearInstance ? { gearInstance } : {}),
    });
  }

  emit(event: SimEvent): void {
    this.events.push(event);
  }

  getSpeciesKills(monsterId: string): number {
    return (this.initialBestiaryKills[monsterId] ?? 0) + (this.runBestiaryKills[monsterId] ?? 0);
  }

  allocateVolleyCastId(): number {
    const id = this.nextVolleyCastId++;
    this.volleyHits.set(id, new Set<number>());
    if (this.volleyHits.size > 24) {
      const oldest = this.volleyHits.keys().next().value;
      if (oldest !== undefined) this.volleyHits.delete(oldest);
    }
    return id;
  }

  emitCastFailed(reason: 'no_mana' | 'exhausted' | 'no_rune' | 'guarded' | 'blocked', label: string): void {
    if (this.elapsedTime - this.lastCastFailTime < 0.45) return;
    this.lastCastFailTime = this.elapsedTime;
    this.emit({
      type: 'cast_failed',
      reason,
      x: this.player.x,
      y: this.player.y,
      label,
    });
  }

  clearActionBuffer(): void {
    this.actionBuffer.length = 0;
  }

  closeShrine(): void {
    if (this.phase === 'shrine') {
      this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
    }
  }

  drainEvents(): SimEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  getSummary(): RunSummary {
    return {
      vocationId: this.player.vocationId,
      level: this.player.level,
      expeditionRank: this.expeditionRank,
      delveStreak: this.delveStreak,
      elapsedSeconds: this.elapsedTime,
      kills: this.totalKills,
      gold: this.player.gold,
      floorNumber: this.floor.floorNumber,
      bossDefeated: this.bossDefeated,
      killerName: this.killerName || undefined,
      protectedByAoL: this.protectedByAoL || undefined,
    };
  }

  /** Returns true if a Floor -2 Crypt Brazier has been lit within 190px of (x, y). */
  isMonsterNearLitBrazier(x: number, y: number): boolean {
    for (const pr of this.props) {
      if (pr.kind === 'crypt_brazier' && pr.state === 'used') {
        if (Math.hypot(pr.x - x, pr.y - y) <= 190) return true;
      }
    }
    return false;
  }

  /** Summons the current floor's Raid Boss immediately (Blood Bell interaction or timeout). */
  summonBossEarly(): boolean {
    if (this.bossSpawned || this.bossDefeated) return false;
    this.bossSpawned = true;
    const bossDef = getMonsterDef(this.floor.bossId);
    const anchor = this.pickFarSpawnAnchor();
    const primary = this.spawnMonster(bossDef.id, anchor.x, anchor.y);

    // Sovereign Keystone: Twin Throne (20% Twin Raid Boss pair on Endless Depth -5+ for 2x Spoils!)
    if (
      !this.gauntletMeta &&
      !this.pinnacleMode &&
      this.floor.floorNumber >= 5 &&
      this.atlasMods.twinThroneChance > 0 &&
      this.rng.chance(this.atlasMods.twinThroneChance)
    ) {
      this.twinBossActive = true;
      const twinPos = this.map.snapToOpenPosition(anchor.x + 84, anchor.y - 48, primary.radius);
      const twin = this.spawnMonster(bossDef.id, twinPos.x, twinPos.y);
      primary.maxHp = Math.round(primary.maxHp * 0.78);
      primary.hp = primary.maxHp;
      twin.maxHp = Math.round(twin.maxHp * 0.78);
      twin.hp = twin.maxHp;
      const twinAnnouncement = `TWIN THRONE AWAKENED! TWO ${bossDef.name.toUpperCase()}S DESCEND — SLAY BOTH FOR 2× KEYS, 2× EMBERS & GUARANTEED UNIQUE!`;
      this.emit({
        type: 'boss_spawned',
        monsterId: bossDef.id,
        name: `TWIN ${bossDef.name.toUpperCase()}`,
        announcement: twinAnnouncement,
      });
      this.emit({ type: 'server_log', tone: 'raid', text: twinAnnouncement });
      return true;
    }

    const announcement =
      bossDef.raidAnnouncement ?? `${bossDef.name} has entered the dungeon!`;
    this.emit({
      type: 'boss_spawned',
      monsterId: bossDef.id,
      name: bossDef.name,
      announcement,
    });
    this.emit({ type: 'server_log', tone: 'raid', text: announcement });
    return true;
  }

  /** Consumes 1 Sanctified Reroll Token to roll a fresh set of 3 Arcana / Keystone choices! */
  rerollUpgradeChoices(): boolean {
    if (this.phase !== 'level_up') return false;
    const tokens = this.player.rerollTokens ?? 0;
    if (tokens <= 0) return false;
    this.player.rerollTokens = tokens - 1;
    const prevIds = new Set(this.pendingUpgradeChoices.map((u) => u.id));
    let fresh = this.rollUpgradeChoices(this.expeditionRank, prevIds);
    if (fresh.length === 0) {
      fresh = this.rollUpgradeChoices(this.expeditionRank);
    }
    this.pendingUpgradeChoices = fresh;
    this.emit({
      type: 'server_log',
      tone: 'system',
      text: `Sanctified Reroll Token spent! Fresh Arcana presented (${this.player.rerollTokens} left).`,
    });
    return true;
  }

  /** Executes a single fixed 60 Hz simulation step */
  step(input: InputFrame, dt = FIXED_DT): void {
    if (this.phase !== 'playing') return;

    this.elapsedTime += dt;
    this.floorTime += dt;

    // 1. Update timers & derived stat caps
    this.tickTimers(dt);
    this.map.tickTempWalls(dt);

    // 2. Interactive Props (Walk-Over Shrines, 0.65s Stand-to-Unseal Strongboxes, Contextual [E]/[T]/Click) & Target-Lock
    updatePropProximityInteractions(this, dt);
    if (input.interactProp) {
      const interacted = tryInteractNearestProp(this);
      if (!interacted && this.bossDefeated && this.phase === 'playing') {
        this.openShrine();
      }
    }
    if (input.clickTarget) {
      const handledProp = tryInteractPropAtWorld(this, input.clickTarget.x, input.clickTarget.y);
      if (!handledProp) {
        this.tryLockTargetAt(input.clickTarget.x, input.clickTarget.y);
      }
    }
    if (input.cycleTarget) {
      this.cycleLockedTarget();
    }
    this.ensureSmartAutoLock();

    const aimDx = input.aimWorldX - this.player.x;
    const aimDy = input.aimWorldY - this.player.y;
    if (input.manualAimOverride || Math.hypot(aimDx, aimDy) >= 4) {
      this.player.aimAngle = Math.atan2(aimDy, aimDx);
    } else {
      const locked = this.getLockedTarget();
      if (locked) {
        this.player.aimAngle = Math.atan2(locked.y - this.player.y, locked.x - this.player.x);
      } else if (Math.abs(input.moveX) > 0.01 || Math.abs(input.moveY) > 0.01) {
        this.player.aimAngle = Math.atan2(input.moveY, input.moveX);
      }
    }

    // 3. Process incoming actions & 100ms input buffer (never hijack [E] Mana Potion near chests!)
    for (const actionId of input.actions) {
      const overrideAim = input.actionAimOverrides?.[actionId];
      this.actionBuffer.push({ actionId, remaining: INPUT_BUFFER_WINDOW, overrideAim });
    }
    this.processActionBuffer(
      input.aimWorldX,
      input.aimWorldY,
      Boolean(input.manualAimOverride),
      Boolean(input.mouseAimActive),
      dt,
    );

    // 4. Rebuild spatial hash for O(1) combat & collision queries
    this.rebuildSpatialHash();

    // 5. Move player + resolve wall collisions
    this.updatePlayerMovement(input.moveX, input.moveY, dt);

    // 6. Primary auto-attack
    this.updateAutoAttack(dt);

    // 7. Update monsters (AI, telegraphs, status DoTs), player minions & hard body-blocking
    this.updateMonsters(dt);
    this.updateMinions(dt);
    this.resolveHardBodyBlocking();

    // 8. Projectiles, Ground Fields & Delayed Molten Hazards
    this.updateProjectiles(dt);
    this.updateGroundFields(dt);
    this.updateDelayedHazards(dt);

    // 9. Corpses & tight-proximity loot pickup
    this.updateCorpsesAndLoot(dt);

    // 10. Wave Director, Greed Altar, Abyssal Breach & Raid Boss
    this.updateWaveDirector(dt);
    this.updateGreedAltar(dt);
    this.updateBreachEvent(dt);

    // 11. Record compact 4 Hz Haunted Ghost trail during Daily Sunken Gauntlet runs
    if (this.gauntletMeta) {
      this.ghostRecorder.recordStep(
        dt,
        this.elapsedTime,
        this.player.x,
        this.player.y,
        this.player.facing,
        this.floor.floorNumber,
      );
    }
  }

  private tickTimers(dt: number): void {
    const p = this.player;
    const stats = computePlayerStats(p);
    p.maxHp = stats.maxHp;
    p.maxMana = stats.maxMana;
    if (p.hp > p.maxHp) p.hp = p.maxHp;
    if (p.mana > p.maxMana) p.mana = p.maxMana;

    // 1.0s Tibia shielding cycle reset
    p.shieldCycleTimer -= dt;
    if (p.shieldCycleTimer <= 0) {
      p.shieldCycleTimer = 1.0;
      p.shieldedHitsThisCycle = 0;
      this.shieldedAttackerIds.clear();
    }

    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (p.attackRecoilTimer > 0) p.attackRecoilTimer = Math.max(0, p.attackRecoilTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if ((p.thornsIcd ?? 0) > 0) p.thornsIcd = Math.max(0, p.thornsIcd! - dt);
    if ((p.retributionIcd ?? 0) > 0) p.retributionIcd = Math.max(0, p.retributionIcd! - dt);
    if ((p.ironWrathTimer ?? 0) > 0) {
      p.ironWrathTimer = Math.max(0, p.ironWrathTimer! - dt);
      if (p.ironWrathTimer <= 0) p.ironWrathStacks = 0;
    }
    p.arcaneBarrierMax = stats.arcaneBarrierCap;
    if (p.arcaneBarrier > stats.arcaneBarrierCap) p.arcaneBarrier = stats.arcaneBarrierCap;
    if (stats.hasEquipmentMagicShield && p.hitFlashTimer <= 0 && p.arcaneBarrier < stats.arcaneBarrierCap) {
      p.arcaneBarrier = Math.min(stats.arcaneBarrierCap, p.arcaneBarrier + stats.arcaneBarrierCap * 0.14 * dt);
    }
    if (!hasStatus(p.statuses, 'magic_shield') && !stats.hasEquipmentMagicShield && p.arcaneBarrier > 0) {
      p.arcaneBarrier = 0;
    }
    // Shroud of the Plaguewalker (Druid Unique): drop persistent Venom-Frost fields while moving!
    if (stats.activeUniques.includes('shroud_of_the_plaguewalker') && p.isMoving) {
      p.plagueTrailTimer = (p.plagueTrailTimer ?? 0) - dt;
      if (p.plagueTrailTimer <= 0) {
        p.plagueTrailTimer = 0.65;
        const existingTrails = this.groundFields.filter((f) => f.owner === 'player' && f.kind === 'plague_trail');
        if (existingTrails.length >= 8) {
          const oldest = existingTrails[0]!;
          const idx = this.groundFields.indexOf(oldest);
          if (idx >= 0) this.groundFields.splice(idx, 1);
        }
        this.groundFields.push({
          id: this.nextEntityId++,
          owner: 'player',
          kind: 'plague_trail',
          x: p.x,
          y: p.y,
          radius: 44,
          element: 'earth',
          damagePerTick: Math.max(10, Math.round(12 + stats.magicLevel * 0.75)),
          tickInterval: 0.65,
          tickTimer: 0.15,
          remaining: 5.0,
          appliesStatus: { type: 'chill', duration: 2.0, magnitude: 0.35 },
        });
      }
    }
    if (this.briarHealCooldown > 0) this.briarHealCooldown = Math.max(0, this.briarHealCooldown - dt);
    if (this.stormConduitCooldown > 0) this.stormConduitCooldown = Math.max(0, this.stormConduitCooldown - dt);
    if (this.bastionRiposteCooldown > 0) this.bastionRiposteCooldown = Math.max(0, this.bastionRiposteCooldown - dt);
    if (this.diagonalDuelistCooldown > 0) this.diagonalDuelistCooldown = Math.max(0, this.diagonalDuelistCooldown - dt);
    if (this.manualUnlockTimer > 0) this.manualUnlockTimer = Math.max(0, this.manualUnlockTimer - dt);

    // Blood Pact Frenzy Keystone hysteresis (<40% HP ignites Frenzy; >=65% HP calms it)
    if ((p.upgradeStacks['keystone_blood_pact'] ?? 0) > 0) {
      if (!p.bloodPactActive && p.hp > 0 && p.hp <= p.maxHp * 0.4) {
        p.bloodPactActive = true;
        this.emit({
          type: 'keystone_proc',
          keystoneId: 'keystone_blood_pact',
          name: 'BLOOD FRENZY!',
          x: p.x,
          y: p.y,
          colorHex: '#ef4444',
          range: 72,
        });
      } else if (p.bloodPactActive && p.hp >= p.maxHp * 0.65) {
        p.bloodPactActive = false;
      }
    } else if (p.bloodPactActive) {
      p.bloodPactActive = false;
    }

    // Cooldown groups
    p.groupCooldowns.attack = Math.max(0, p.groupCooldowns.attack - dt);
    p.groupCooldowns.healing = Math.max(0, p.groupCooldowns.healing - dt);
    p.groupCooldowns.support = Math.max(0, p.groupCooldowns.support - dt);
    p.groupCooldowns.potion = Math.max(0, p.groupCooldowns.potion - dt);

    for (const id of Object.keys(p.spellCooldowns)) {
      const next = (p.spellCooldowns[id] ?? 0) - dt;
      if (next <= 0) delete p.spellCooldowns[id];
      else p.spellCooldowns[id] = next;
    }

    // Passive mana regen (Whispering Boots / Arcane Siphon / Mana Shrine) & dedicated HP regen (Whispering Boots only!)
    if (stats.manaRegenBonus > 0) {
      p.mana = Math.min(p.maxMana, p.mana + stats.manaRegenBonus * dt);
    }
    if (stats.hpRegenBonus > 0) {
      p.hp = Math.min(p.maxHp, p.hp + stats.hpRegenBonus * dt);
    }

    // Food regeneration (authentic Tibia slow sustain + Promotion 1.35x bonus!) + Vampiric Imbuement passive HP regen
    const lifeLeechUp = p.upgradeStacks['life_leech'] ?? 0;
    if (lifeLeechUp > 0) {
      p.hp = Math.min(p.maxHp, p.hp + lifeLeechUp * 2.0 * dt);
    }
    if (p.foodTimer > 0) {
      p.foodTimer = Math.max(0, p.foodTimer - dt);
      const promoMult = p.isPromoted ? 1.35 : 1.0;
      const manaConsUp = p.upgradeStacks['mana_conservation'] ?? 0;
      const hpPerSec =
        (p.vocationId === 'knight' ? 2.4 : p.vocationId === 'paladin' ? 1.7 : 1.1) * promoMult;
      const mpPerSec =
        ((p.vocationId === 'sorcerer'
          ? 4.0
          : p.vocationId === 'druid'
            ? 3.4
            : p.vocationId === 'paladin'
              ? 2.3
              : 1.6) +
          manaConsUp * 1.5) *
        promoMult;
      p.hp = Math.min(p.maxHp, p.hp + hpPerSec * dt);
      p.mana = Math.min(p.maxMana, p.mana + mpPerSec * dt);
    }

    // Active status effects on player
    for (let i = p.statuses.length - 1; i >= 0; i--) {
      const st = p.statuses[i]!;
      st.remaining -= dt;

      if (st.type === 'poison' || st.type === 'burn') {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 1.0;
          const elem = st.type === 'poison' ? 'earth' : 'fire';
          applyDamageToPlayer(this, st.magnitude, elem, false, st.type === 'poison' ? 'Poison' : 'Fire', undefined, true);
        }
      } else if (st.type === 'regen') {
        st.tickTimer -= dt;
        if (st.tickTimer <= 0) {
          st.tickTimer = 1.0;
          const healTick = Math.round(st.magnitude);
          if (p.hp < p.maxHp) {
            p.hp = Math.min(p.maxHp, p.hp + healTick);
            this.emit({ type: 'heal', target: 'player', x: p.x, y: p.y, amount: healTick });
          }
        }
      }

      if (st.remaining <= 0) {
        p.statuses.splice(i, 1);
      }
    }
  }

  private processActionBuffer(
    aimWorldX: number,
    aimWorldY: number,
    manualAimOverride: boolean,
    mouseAimActive: boolean,
    dt: number,
  ): void {
    for (let i = this.actionBuffer.length - 1; i >= 0; i--) {
      const entry = this.actionBuffer[i]!;
      let res: 'executed' | 'on_cooldown' | 'unavailable';

      if (entry.actionId === 'use_hp_potion') {
        res = tryUsePotion(this, 'hp');
      } else if (entry.actionId === 'use_mp_potion') {
        res = tryUsePotion(this, 'mp');
      } else if (entry.actionId === 'quick_swap_ring') {
        res = tryQuickSwapRing(this);
      } else {
        const ax = entry.overrideAim ? entry.overrideAim.x : aimWorldX;
        const ay = entry.overrideAim ? entry.overrideAim.y : aimWorldY;
        const manual = entry.overrideAim ? entry.overrideAim.manual : manualAimOverride;
        res = tryCastSpell(this, entry.actionId, ax, ay, manual, mouseAimActive);
      }

      if (res === 'executed' || res === 'unavailable') {
        this.actionBuffer.splice(i, 1);
      } else {
        entry.remaining -= dt;
        if (entry.remaining <= 0) {
          this.emitCastFailed('exhausted', 'EXHAUSTED!');
          this.actionBuffer.splice(i, 1);
        }
      }
    }
  }

  private rebuildSpatialHash(): void {
    this.spatialHash.clear();
    for (let i = 0; i < this.monsters.length; i++) {
      const m = this.monsters[i]!;
      if (m.hp > 0) this.spatialHash.insert(m);
    }
  }

  private updatePlayerMovement(moveX: number, moveY: number, dt: number): void {
    const p = this.player;
    const stats = computePlayerStats(p);

    let mx = moveX;
    let my = moveY;

    // Drunk directional jitter (unless wearing Dwarven Ring)
    if (!stats.preventsDrunk && hasStatus(p.statuses, 'drunk') && (mx !== 0 || my !== 0)) {
      const jitter = Math.sin(this.elapsedTime * 11) * 0.75;
      const cos = Math.cos(jitter);
      const sin = Math.sin(jitter);
      const nx = mx * cos - my * sin;
      const ny = mx * sin + my * cos;
      mx = nx;
      my = ny;
    }

    const len = Math.hypot(mx, my);
    if (len > 0.001) {
      // Preserve analog joystick speed (0..1) for crisp diagonal micro-stepping on touch!
      const speedScale = Math.min(1, len);
      mx /= len;
      my /= len;
      p.vx = mx * stats.speed * speedScale;
      p.vy = my * stats.speed * speedScale;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.facing = vectorToDirection4(mx, my, p.facing);
      p.isMoving = true;
      p.animTimer += dt * ((stats.speed * speedScale) / 120);
    } else {
      p.vx = 0;
      p.vy = 0;
      p.isMoving = false;
    }

    this.map.resolveCircleCollision(p, p.radius);
  }

  getLockedTarget(): MonsterEntity | null {
    const id = this.player.lockedTargetId;
    if (id === null) return null;
    const locked = this.monsters.find(
      (m) => m.id === id && m.hp > 0 && !hasStatus(m.statuses, 'invisible'),
    );
    if (!locked) {
      this.player.lockedTargetId = null;
      return null;
    }
    const dist = Math.hypot(locked.x - this.player.x, locked.y - this.player.y);
    if (dist > 440) {
      this.player.lockedTargetId = null;
      return null;
    }
    return locked;
  }

  findNearestVisibleMonster(maxRange: number): MonsterEntity | null {
    const p = this.player;
    let best: MonsterEntity | null = null;
    let bestScore = Infinity;
    for (const m of this.monsters) {
      if (m.hp <= 0 || hasStatus(m.statuses, 'invisible')) continue;
      const dist = Math.hypot(m.x - p.x, m.y - p.y);
      if (dist > maxRange + m.radius) continue;
      if (!this.map.hasLineOfSight(p.x, p.y, m.x, m.y)) continue;
      // Gently prioritize Raid Bosses in range while preferring immediate melee threats
      const score = m.isBoss && dist <= 340 ? dist * 0.65 : dist;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  }

  private ensureSmartAutoLock(): void {
    const current = this.getLockedTarget();
    if (current || !this.autoLockTarget || this.manualUnlockTimer > 0) return;
    const next = this.findNearestVisibleMonster(360);
    if (next) {
      this.player.lockedTargetId = next.id;
    }
  }

  cycleLockedTarget(): void {
    this.manualUnlockTimer = 0;
    const p = this.player;
    const visible = this.monsters
      .filter((m) => {
        if (m.hp <= 0 || hasStatus(m.statuses, 'invisible')) return false;
        const dist = Math.hypot(m.x - p.x, m.y - p.y);
        return dist <= 400 + m.radius && this.map.hasLineOfSight(p.x, p.y, m.x, m.y);
      })
      .sort((a, b) => {
        if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
        const da = Math.hypot(a.x - p.x, a.y - p.y);
        const db = Math.hypot(b.x - p.x, b.y - p.y);
        if (Math.abs(da - db) > 12) return da - db;
        return a.id - b.id;
      });

    if (visible.length === 0) {
      p.lockedTargetId = null;
      return;
    }
    const curIdx = visible.findIndex((m) => m.id === p.lockedTargetId);
    const nextIdx = curIdx === -1 ? 0 : (curIdx + 1) % visible.length;
    p.lockedTargetId = visible[nextIdx]!.id;
  }

  private tryLockTargetAt(worldX: number, worldY: number): void {
    let best: MonsterEntity | null = null;
    let bestDistSq = 54 * 54;
    for (const m of this.monsters) {
      if (m.hp <= 0 || hasStatus(m.statuses, 'invisible')) continue;
      const dx = m.x - worldX;
      const dy = m.y - worldY;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = m;
      }
    }
    this.player.lockedTargetId = best ? best.id : null;
    this.manualUnlockTimer = best ? 0 : 1.35;
  }

  private findAutoAttackTarget(range: number): MonsterEntity | null {
    const p = this.player;

    // Prefer locked Battle-List target if still alive, visible & in range
    if (p.lockedTargetId !== null) {
      const locked = this.monsters.find(
        (m) => m.id === p.lockedTargetId && m.hp > 0 && !hasStatus(m.statuses, 'invisible'),
      );
      if (!locked) {
        p.lockedTargetId = null;
      } else {
        const dist = Math.hypot(locked.x - p.x, locked.y - p.y);
        if (dist <= range + locked.radius && this.map.hasLineOfSight(p.x, p.y, locked.x, locked.y)) {
          return locked;
        }
      }
    }

    // Otherwise nearest visible monster with line-of-sight
    const candidates = this.spatialHash.queryRadius(p.x, p.y, range, this.queryScratch);
    let nearest: MonsterEntity | null = null;
    let bestDistSq = Infinity;
    for (const m of candidates) {
      if (m.hp <= 0 || hasStatus(m.statuses, 'invisible')) continue;
      const dx = m.x - p.x;
      const dy = m.y - p.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq && this.map.hasLineOfSight(p.x, p.y, m.x, m.y)) {
        bestDistSq = dSq;
        nearest = m;
      }
    }
    return nearest;
  }

  private updateAutoAttack(dt: number): void {
    const p = this.player;
    const voc = getVocationDef(p.vocationId);
    const stats = computePlayerStats(p);

    p.autoAttackTimer -= dt * stats.attackSpeedMult;
    if (p.autoAttackTimer > 0) return;

    // Iron Guard reduces outgoing attack power by 50% while active (no longer freezes auto-attacks)
    const ironGuardMult = hasStatus(p.statuses, 'iron_guard') ? 0.5 : 1.0;

    const target = this.findAutoAttackTarget(voc.autoAttack.range * stats.weaponRangeMult);
    if (!target) return;

    // Authentic Tibia Sorcerer/Druid Wand/Rod Mana Cost — running dry silences your wand!
    const wandMana = Math.round(stats.wandManaCost * stats.manaCostMult);
    if (wandMana > 0) {
      if (p.mana < wandMana) {
        p.autoAttackTimer = 0.5;
        this.emitCastFailed('no_mana', 'WAND: NO MANA!');
        return;
      }
      p.mana -= wandMana;
      const trainMult = p.activeBlessings.includes('wisdom') ? 1.25 : 1.0;
      p.magicLevel += wandMana * 0.003 * trainMult;
    }

    p.autoAttackTimer = voc.autoAttack.interval;
    p.attackRecoilTimer = 0.24;
    const angle = Math.atan2(target.y - p.y, target.x - p.x);
    p.attackAngle = angle;

    const element = stats.elementalOverride ?? voc.autoAttack.element;
    const baseDmg = this.rng.range(voc.autoAttack.minDamage, voc.autoAttack.maxDamage);
    const isPaladin = p.vocationId === 'paladin';
    const skillBonus = isPaladin
      ? stats.distanceSkill * 0.92 + stats.attackBonus
      : voc.autoAttack.isRanged
        ? stats.magicLevel * 0.85 + stats.attackBonus
        : stats.meleeSkill * 0.85 + stats.attackBonus;

    let dmg = (baseDmg + skillBonus) * ironGuardMult;
    if (!voc.autoAttack.isRanged && hasStatus(p.statuses, 'blood_rage')) {
      dmg *= 1.38;
    } else if (isPaladin && hasStatus(p.statuses, 'eagle_eye')) {
      dmg *= 1.42;
    }
    if ((element === 'energy' || element === 'ice') && stats.energyIceDamageMult > 1) {
      dmg *= stats.energyIceDamageMult;
    }
    if (!voc.autoAttack.isRanged && stats.meleeDamageMult > 1) {
      dmg *= stats.meleeDamageMult;
    }

    // Critical Strike chance (Royal Paladin + Radiant Lantern + Windwalker Set + Diagonal Duelist) applies to auto-attacks!
    const diagCrit = evaluateDiagonalDuelist(this, target);
    const totalCrit = Math.min(0.95, stats.critChance + diagCrit);
    const isCrit = totalCrit > 0 && this.rng.chance(totalCrit);
    if (isCrit) {
      dmg *= 1.6;
    }

    const effAttackRange = voc.autoAttack.range * stats.weaponRangeMult;

    const trainMult = p.activeBlessings.includes('wisdom') ? 1.25 : 1.0;
    if (voc.autoAttack.isRanged) {
      p.attackAnimKind = 'ranged';
      if (isPaladin) {
        p.distanceSkill += 0.04 * trainMult;
      }
      this.emit({
        type: 'auto_attack',
        kind: isPaladin ? 'arrow' : 'bolt',
        x: p.x,
        y: p.y,
        angle,
        range: effAttackRange,
        element,
        crit: isCrit,
      });
      const speed = voc.autoAttack.projectileSpeed ?? 420;
      const isIce = element === 'ice';
      const isFire = element === 'fire';
      const isHoly = element === 'holy';
      const isDawnbreaker = stats.activeUniques.includes('dawnbreaker_spear');
      const blockPierce = stats.activeUniques.includes('whispering_caltrop_quiver');
      const canPierceAuto = isDawnbreaker && !blockPierce;
      this.spawnProjectile({
        owner: 'player',
        x: p.x,
        y: p.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: isPaladin ? 7 : 8,
        damage: Math.round(dmg),
        element,
        remainingDist: effAttackRange + 60,
        colorHex: isDawnbreaker
          ? '#FEF08A'
          : isPaladin
            ? '#FACC15'
            : isIce
              ? '#38BDF8'
              : isFire
                ? '#F26419'
                : isHoly
                  ? '#FEF08A'
                  : '#9B5DE5',
        glowHex: isPaladin
          ? '#FEF9C3'
          : isIce
            ? '#E0F2FE'
            : isFire
              ? '#FFE066'
              : '#E9D5FF',
        kind: isPaladin ? 'arrow' : 'bolt',
        piercing: canPierceAuto,
        hitIds: canPierceAuto ? [] : undefined,
        hybridElement: stats.hybridElement,
        crit: isCrit,
        appliesStatus:
          p.vocationId === 'druid' && isIce
            ? { type: 'chill', duration: 1.5, magnitude: 0.22 }
            : undefined,
      });
    } else {
      p.attackAnimKind = 'melee';
      p.meleeSkill += 0.035 * trainMult;
      const extraTargets = (voc.autoAttack.cleaveTargets ?? 1) - 1;
      this.emit({
        type: 'auto_attack',
        kind: 'melee',
        x: p.x,
        y: p.y,
        angle,
        range: effAttackRange,
        element: stats.hybridElement ?? element,
        cleave: extraTargets > 0,
        crit: isCrit,
      });
      const dealMelee = (m: MonsterEntity, amount: number, hitAngle: number, kb: number) => {
        let totalDealt = 0;
        if (stats.hybridElement) {
          // 70% Physical / 30% Elemental — propagate isCrit cleanly to both halves!
          const physPart = Math.round(amount * 0.7);
          const elemPart = Math.max(1, amount - physPart);
          totalDealt += applyDamageToMonster(this, m, physPart, element, hitAngle, kb, isCrit);
          if (m.hp > 0) {
            totalDealt += applyDamageToMonster(this, m, elemPart, stats.hybridElement, hitAngle, 0, isCrit);
          }
        } else {
          totalDealt += applyDamageToMonster(this, m, amount, element, hitAngle, kb, isCrit);
        }
        // Wire Fire Sword / Abyssal Blade / Mastery melee ignite burn!
        if (totalDealt > 0 && m.hp > 0 && stats.meleeIgniteBurn) {
          applyStatus(m.statuses, 'burn', 3.5, 12);
        }
      };

      dealMelee(target, Math.round(dmg), angle, 60);
      tryBreakBarrelsInArea(this, p.x + Math.cos(angle) * 28, p.y + Math.sin(angle) * 28, effAttackRange * 0.75);

      // Executioner's Cleaver (Knight Weapon Unique): every 3rd swing unleashes a 110px Stagger Shockwave!
      if (stats.activeUniques.includes('executioners_cleaver')) {
        p.cleaverHitCount = (p.cleaverHitCount ?? 0) + 1;
        if (p.cleaverHitCount % 3 === 0) {
          const slamDmg = Math.round(dmg * 1.2);
          const slamTargets = this.spatialHash.queryRadius(target.x, target.y, 110, this.queryScratch);
          for (const st of slamTargets) {
            if (st.hp <= 0) continue;
            const sAng = Math.atan2(st.y - p.y, st.x - p.x);
            const dealt = applyDamageToMonster(this, st, slamDmg, 'physical', sAng, 130, isCrit, true);
            if (dealt > 0 && st.hp > 0 && !st.isBoss) {
              applyStatus(st.statuses, 'paralyze', 1.1, 0.95);
            }
          }
          this.emit({
            type: 'keystone_proc',
            keystoneId: 'unique_executioner_slam',
            name: 'EXECUTIONER SLAM!',
            x: target.x,
            y: target.y,
            colorHex: '#ef4444',
            range: 110,
          });
        }
      }

      // Knight 2-target frontal sword cleave!
      if (extraTargets > 0) {
        const nearby = this.spatialHash.queryRadius(p.x, p.y, effAttackRange + 10, this.queryScratch);
        let cleaved = 0;
        for (const other of nearby) {
          if (other.id === target.id || other.hp <= 0 || hasStatus(other.statuses, 'invisible')) continue;
          const otherAngle = Math.atan2(other.y - p.y, other.x - p.x);
          if (Math.abs(normalizeAngle(otherAngle - angle)) <= 1.05) {
            dealMelee(other, Math.round(dmg * 0.8), otherAngle, 50);
            cleaved += 1;
            if (cleaved >= extraTargets) break;
          }
        }
      }
    }
  }

  private updateMonsters(dt: number): void {
    const p = this.player;

    for (let i = this.monsters.length - 1; i >= 0; i--) {
      const m = this.monsters[i]!;
      if (m.hp <= 0) {
        this.monsters.splice(i, 1);
        continue;
      }

      const def = getMonsterDef(m.defId);
      if (m.hitFlashTimer > 0) m.hitFlashTimer = Math.max(0, m.hitFlashTimer - dt);
      if (m.attackAnimTimer && m.attackAnimTimer > 0) {
        m.attackAnimTimer = Math.max(0, m.attackAnimTimer - dt);
      }

      // Boss Phase II Enrage invulnerable roar pause (1.1s)
      if ((m.phaseInvulnTimer ?? 0) > 0) {
        m.phaseInvulnTimer = Math.max(0, m.phaseInvulnTimer! - dt);
        m.vx *= 0.8;
        m.vy *= 0.8;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        this.map.resolveCircleCollision(m, m.radius);
        continue;
      }

      // Boss Phase II signature telegraphed arena pattern cadence
      if (m.isBoss && m.bossPhase === 2 && !m.telegraph) {
        m.phasePatternCooldown = (m.phasePatternCooldown ?? 5.5) - dt;
        if (m.phasePatternCooldown <= 0) {
          this.triggerBossPhase2Pattern(m);
          m.phasePatternCooldown =
            m.defId === 'abyssal_overlord' ? 6.8 : m.defId === 'pyre_wyrm' ? 6.0 : 6.4;
        }
      }

      // Tick attack cooldowns (Hasted elites & Phase II Raid Bosses recover faster!)
      const cdRate = hasEliteAffix(m, 'hasted') ? 1.32 : m.isBoss && m.bossPhase === 2 ? 1.35 : 1.0;
      for (const atkId of Object.keys(m.attackCooldowns)) {
        m.attackCooldowns[atkId] = Math.max(0, (m.attackCooldowns[atkId] ?? 0) - dt * cdRate);
      }

      // Arcane-Warded Elite barrier regeneration after 3.5s out of combat
      if (hasEliteAffix(m, 'arcane_ward') && (m.eliteShieldMax ?? 0) > 0) {
        if ((m.eliteShieldDelay ?? 0) > 0) {
          m.eliteShieldDelay = Math.max(0, m.eliteShieldDelay! - dt);
        } else if ((m.eliteShield ?? 0) < m.eliteShieldMax!) {
          m.eliteShield = Math.min(m.eliteShieldMax!, (m.eliteShield ?? 0) + m.eliteShieldMax! * 0.12 * dt);
        }
      }

      // Shielding Elite periodic 1.8s 85% DR arcane dome (every 7.0s)
      if (hasEliteAffix(m, 'shielding')) {
        if ((m.shieldingActiveTimer ?? 0) > 0) {
          m.shieldingActiveTimer = Math.max(0, m.shieldingActiveTimer! - dt);
        } else {
          m.shieldingTimer = (m.shieldingTimer ?? 5.2) - dt;
          if (m.shieldingTimer <= 0) {
            m.shieldingActiveTimer = 1.8;
            m.shieldingTimer = 7.0;
          }
        }
      }

      // Molten Elite burning trail ember pools
      if (hasEliteAffix(m, 'molten')) {
        m.moltenTrailTimer = (m.moltenTrailTimer ?? 1.4) - dt;
        if (m.moltenTrailTimer <= 0) {
          m.moltenTrailTimer = 1.45;
          this.groundFields.push({
            id: this.nextEntityId++,
            owner: 'monster',
            x: m.x,
            y: m.y,
            radius: 26,
            element: 'fire',
            damagePerTick: 8 + this.floor.floorNumber * 4,
            tickInterval: 0.7,
            tickTimer: 0.25,
            remaining: 3.2,
          });
        }
      }

      // Shroud of the Plaguewalker (Druid Unique): standing inside own Venom-Frost trail doubles DoT tick rate!
      const plagueDoTBoost =
        this.groundFields.some(
          (gf) =>
            gf.owner === 'player' &&
            gf.kind === 'plague_trail' &&
            Math.hypot(p.x - gf.x, p.y - gf.y) <= gf.radius + p.radius,
        )
          ? 2.0
          : 1.0;

      // Tick monster statuses (Burn, Poison, Haste, Chill, Paralyze/Stun, etc.)
      const sealMods = computeSealModifiers(this.activeSeals);
      let speedMult = 1 + sealMods.monsterSpeedBonus;
      if (hasEliteAffix(m, 'hasted')) speedMult += 0.3;
      if (m.isBoss && m.bossPhase === 2) speedMult += 0.18;
      let isStunned = false;
      for (let s = m.statuses.length - 1; s >= 0; s--) {
        const st = m.statuses[s]!;
        st.remaining -= dt;
        if (st.type === 'haste') speedMult += st.magnitude;
        if (st.type === 'paralyze') {
          speedMult -= st.magnitude;
          if (st.magnitude >= 0.85) isStunned = true;
        }
        if (st.type === 'chill') {
          // Cap Chill slow on Raid Bosses (20%) & Elites (30%) so bosses remain genuinely threatening!
          const effChill = m.isBoss
            ? Math.min(0.2, st.magnitude)
            : m.eliteAffix
              ? Math.min(0.3, st.magnitude)
              : st.magnitude;
          speedMult -= effChill;
        }
        if (st.type === 'burn' || st.type === 'poison') {
          st.tickTimer -= dt * plagueDoTBoost;
          if (st.tickTimer <= 0) {
            st.tickTimer = 1.0;
            applyDamageToMonster(this, m, st.magnitude, st.type === 'burn' ? 'fire' : 'earth', 0, 0);
          }
        }
        if (st.remaining <= 0) m.statuses.splice(s, 1);
      }
      speedMult = isStunned ? 0.04 : Math.max(0.35, speedMult);

      if (m.hp <= 0) continue;

      // Support Synergy Pack AI (Necromancer / Dread Eye / Banshee): periodically Haste or Mend a nearby ally!
      if (m.packRole === 'support' && !isStunned) {
        m.supportCastTimer = (m.supportCastTimer ?? 5.5) - dt;
        if (m.supportCastTimer <= 0) {
          m.supportCastTimer = 7.5;
          const ally = this.monsters.find(
            (other) => other.id !== m.id && other.hp > 0 && Math.hypot(other.x - m.x, other.y - m.y) <= 210,
          );
          if (ally) {
            if (ally.hp < ally.maxHp * 0.78) {
              const mend = Math.round(ally.maxHp * 0.14);
              ally.hp = Math.min(ally.maxHp, ally.hp + mend);
              this.emit({ type: 'heal', target: 'monster', x: ally.x, y: ally.y, amount: mend });
            } else {
              applyStatus(ally.statuses, 'haste', 3.2, 0.35);
            }
          }
        }
      }

      // Stealth Ring hides player from Tier 1-2 monsters (Tier 3-4 elites & bosses still see through it!)
      const pStats = computePlayerStats(p);
      if (pStats.grantsStealth && def.tier <= 2 && !m.isBoss) {
        m.vx *= 0.85;
        m.vy *= 0.85;
        m.x += Math.sin(this.elapsedTime * 1.4 + m.id) * 18 * dt;
        m.y += Math.cos(this.elapsedTime * 1.2 + m.id) * 18 * dt;
        this.map.resolveCircleCollision(m, m.radius);
        continue;
      }

      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);

      // Covetous Treasure Goblin Flee AI (sprints away, trails gold coins, escapes through portal in 14s!)
      if (m.isTreasureGoblin) {
        if (!m.goblinAlerted && dist <= 255) {
          m.goblinAlerted = true;
          this.emit({
            type: 'server_log',
            tone: 'loot',
            text: 'A COVETOUS TREASURE GOBLIN spotted you and is fleeing! Slay it before its gilded escape rift opens!',
          });
        }
        if (m.goblinAlerted) {
          m.goblinEscapeTimer = (m.goblinEscapeTimer ?? 14.0) - dt;
          if (m.goblinEscapeTimer <= 0) {
            this.emit({ type: 'monster_vanished', x: m.x, y: m.y, toX: m.x, toY: m.y });
            this.emit({
              type: 'server_log',
              tone: 'system',
              text: 'The Covetous Treasure Goblin dove into a golden portal and escaped!',
            });
            if (p.lockedTargetId === m.id) p.lockedTargetId = null;
            this.monsters.splice(i, 1);
            continue;
          }
          m.goblinTrailTimer = (m.goblinTrailTimer ?? 1.2) - dt;
          if (m.goblinTrailTimer <= 0) {
            m.goblinTrailTimer = 1.35;
            this.spawnLootDrop(m.x, m.y, 'gold', this.rng.int(12, 26), true);
          }
          const awayAng = Math.atan2(m.y - p.y, m.x - p.x);
          const candidateAngles = [awayAng, awayAng + 0.72, awayAng - 0.72, awayAng + 1.4, awayAng - 1.4];
          let chosenAng = awayAng;
          for (const ang of candidateAngles) {
            const probeX = m.x + Math.cos(ang) * 34;
            const probeY = m.y + Math.sin(ang) * 34;
            const tx = Math.floor(probeX / this.map.tileSize);
            const ty = Math.floor(probeY / this.map.tileSize);
            if (!this.map.isTileBlocked(tx, ty)) {
              chosenAng = ang;
              break;
            }
          }
          const fleeSpeed = def.speed * speedMult;
          m.vx = m.vx * 0.8 + Math.cos(chosenAng) * fleeSpeed * 0.2;
          m.vy = m.vy * 0.8 + Math.sin(chosenAng) * fleeSpeed * 0.2;
          m.facing = vectorToDirection4(m.vx, m.vy, m.facing);
          m.animTimer += dt * (fleeSpeed / 72);
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          this.map.resolveCircleCollision(m, m.radius);
        } else {
          // Idle mischievous pace before alerted
          m.vx *= 0.85;
          m.vy *= 0.85;
          m.x += Math.sin(this.elapsedTime * 1.8 + m.id) * 20 * dt;
          m.y += Math.cos(this.elapsedTime * 1.5 + m.id) * 20 * dt;
          this.map.resolveCircleCollision(m, m.radius);
        }
        continue;
      }

      // Teleporter Elite: blinks behind the hero every 5.5s when within combat engagement range!
      if (hasEliteAffix(m, 'teleporter') && !isStunned && !m.telegraph) {
        m.teleportTimer = (m.teleportTimer ?? 5.5) - dt;
        if (m.teleportTimer <= 0 && dist > 82 && dist <= 360) {
          m.teleportTimer = 5.5;
          const behindAng = p.aimAngle + Math.PI + this.rng.range(-0.35, 0.35);
          const blinkPos = this.map.snapToOpenPosition(
            p.x + Math.cos(behindAng) * 82,
            p.y + Math.sin(behindAng) * 82,
            m.radius,
          );
          const fromX = m.x;
          const fromY = m.y;
          m.x = blinkPos.x;
          m.y = blinkPos.y;
          m.vx = 0;
          m.vy = 0;
          this.emit({ type: 'monster_vanished', x: fromX, y: fromY, toX: m.x, toY: m.y });
        }
      }

      // Radiant Lantern continuously reveals invisible Shadow Warlocks inside its warm glow!
      if (dist <= 320 && hasStatus(p.statuses, 'light') && hasStatus(m.statuses, 'invisible')) {
        removeStatus(m.statuses, 'invisible');
      }

      // Handle active telegraph (freezes rotation so player can step diagonally!)
      if (m.telegraph) {
        m.telegraph.remaining -= dt;
        // Damp knockback while telegraphing
        m.vx *= 0.85;
        m.vy *= 0.85;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        this.map.resolveCircleCollision(m, m.radius);

        if (m.telegraph.remaining <= 0) {
          this.executeTelegraphedMonsterAttack(m, m.telegraph);
          m.telegraph = null;
        }
        continue;
      }

      // Movement toward player (or taunting Blighted Treant / flanking pincer steering!)
      const tauntingTreant =
        !m.isBoss && this.minions.length > 0
          ? this.minions.find((tr) => tr.hp > 0 && Math.hypot(tr.x - m.x, tr.y - m.y) <= 135)
          : undefined;
      const steerDx = tauntingTreant ? tauntingTreant.x - m.x : dx;
      const steerDy = tauntingTreant ? tauntingTreant.y - m.y : dy;
      const steerDist = Math.hypot(steerDx, steerDy);

      const pref = tauntingTreant ? undefined : def.preferredRange;
      if (pref && dist < pref - 28) {
        // Kite backward carefully to stay at shooting range
        const dirX = -dx / (dist || 1);
        const dirY = -dy / (dist || 1);
        const moveSpeed = def.speed * speedMult * 0.85;
        m.vx = m.vx * 0.82 + dirX * moveSpeed * 0.18;
        m.vy = m.vy * 0.82 + dirY * moveSpeed * 0.18;
        m.facing = vectorToDirection4(dx, dy, m.facing);
        m.animTimer += dt * (moveSpeed / 85);
      } else if (steerDist > (pref ? pref + 16 : m.radius + (tauntingTreant ? tauntingTreant.radius : p.radius) - 2)) {
        // Flanking Punishers curve off-axis (±32°) while approaching so swarms pincer instead of clumping straight-line!
        const baseAng = Math.atan2(steerDy, steerDx);
        const flankAng =
          !tauntingTreant && m.flankAngleOffset && steerDist > 92 ? baseAng + m.flankAngleOffset : baseAng;
        const dirX = Math.cos(flankAng);
        const dirY = Math.sin(flankAng);
        const moveSpeed = def.speed * speedMult;
        m.vx = m.vx * 0.82 + dirX * moveSpeed * 0.18;
        m.vy = m.vy * 0.82 + dirY * moveSpeed * 0.18;
        m.facing = vectorToDirection4(dirX, dirY, m.facing);
        m.animTimer += dt * (moveSpeed / 85);
      } else {
        m.vx *= 0.72;
        m.vy *= 0.72;
        m.facing = vectorToDirection4(steerDx, steerDy, m.facing);
      }

      m.x += m.vx * dt;
      m.y += m.vy * dt;
      this.map.resolveCircleCollision(m, m.radius);

      // Taunted monster bites the Blighted Treant if adjacent
      if (tauntingTreant && steerDist <= m.radius + tauntingTreant.radius + 14 && !isStunned) {
        tauntingTreant.hp -= 24 * dt;
      }

      // Elder Druid Promotion passive: enemies colliding with Briar Walls mend player HP!
      if (
        p.isPromoted &&
        p.vocationId === 'druid' &&
        this.briarHealCooldown <= 0 &&
        this.map.tempWalls.some(
          (w) => w.kind === 'wild_growth' && Math.hypot(w.x - m.x, w.y - m.y) <= m.radius + 20,
        )
      ) {
        this.briarHealCooldown = 0.65;
        if (p.hp < p.maxHp) {
          p.hp = Math.min(p.maxHp, p.hp + 5);
          this.emit({ type: 'heal', target: 'player', x: p.x, y: p.y, amount: 5 });
        }
      }

      // Evaluate monster attacks (blocked while stunned by Executioner's Cleaver!)
      if (!isStunned) {
        this.tryMonsterAttacks(m, dist, Math.atan2(dy, dx));
      }
    }
  }

  /** Rod of the Blighted Grove (Druid Unique): ticks summoned Blighted Treant minions! */
  private updateMinions(dt: number): void {
    for (let i = this.minions.length - 1; i >= 0; i--) {
      const tr = this.minions[i]!;
      tr.remaining -= dt;
      tr.attackTimer = Math.max(0, tr.attackTimer - dt);

      // Explode in a 95px Venom burst on death or expiration!
      if (tr.hp <= 0 || tr.remaining <= 0) {
        const nearby = this.spatialHash.queryRadius(tr.x, tr.y, 95, this.queryScratch);
        for (const m of nearby) {
          if (m.hp <= 0) continue;
          const ang = Math.atan2(m.y - tr.y, m.x - tr.x);
          const dealt = applyDamageToMonster(this, m, Math.round(tr.damage * 1.8), 'earth', ang, 85, false, true);
          if (dealt > 0 && m.hp > 0) {
            applyStatus(m.statuses, 'poison', 4.0, Math.max(8, Math.round(tr.damage * 0.4)));
          }
        }
        this.emit({
          type: 'keystone_proc',
          keystoneId: 'unique_treant_burst',
          name: 'BLIGHT BURST!',
          x: tr.x,
          y: tr.y,
          colorHex: '#84cc16',
          range: 95,
        });
        this.minions.splice(i, 1);
        continue;
      }

      // March toward nearest visible monster & slam it
      let target: MonsterEntity | null = null;
      let bestDist = 360;
      for (const m of this.monsters) {
        if (m.hp <= 0 || hasStatus(m.statuses, 'invisible')) continue;
        const d = Math.hypot(m.x - tr.x, m.y - tr.y);
        if (d < bestDist) {
          bestDist = d;
          target = m;
        }
      }
      if (target) {
        const dx = target.x - tr.x;
        const dy = target.y - tr.y;
        const dist = Math.hypot(dx, dy) || 1;
        tr.facing = vectorToDirection4(dx, dy, tr.facing);
        if (dist > tr.radius + target.radius + 8) {
          tr.x += (dx / dist) * 112 * dt;
          tr.y += (dy / dist) * 112 * dt;
          this.map.resolveCircleCollision(tr, tr.radius);
        } else if (tr.attackTimer <= 0) {
          tr.attackTimer = 0.9;
          const ang = Math.atan2(dy, dx);
          const dealt = applyDamageToMonster(this, target, tr.damage, 'earth', ang, 45, false, false);
          if (dealt > 0 && target.hp > 0) {
            applyStatus(target.statuses, 'poison', 3.5, Math.max(6, Math.round(tr.damage * 0.3)));
          }
        }
      }
    }
  }

  private tryMonsterAttacks(m: MonsterEntity, distToPlayer: number, angleToPlayer: number): void {
    const def = getMonsterDef(m.defId);
    const p = this.player;

    for (const atk of def.attacks) {
      if ((m.attackCooldowns[atk.id] ?? 0) > 0) continue;

      if (atk.kind === 'self_heal') {
        if (m.hp < m.maxHp * 0.58) {
          m.attackCooldowns[atk.id] = atk.cooldown;
          const heal = Math.round(this.rng.range(atk.minDamage, atk.maxDamage));
          m.hp = Math.min(m.maxHp, m.hp + heal);
          this.emit({ type: 'heal', target: 'monster', x: m.x, y: m.y, amount: heal });
        }
        continue;
      }

      const effectiveRange = atk.range + (atk.kind === 'melee' ? p.radius : 0);
      if (distToPlayer > effectiveRange) continue;

      if (atk.kind === 'melee') {
        m.attackCooldowns[atk.id] = atk.cooldown;
        // Heavy Tier 3-4 bruisers & Raid Bosses telegraph melee strikes (0.24-0.32s anticipation windup!)
        if (atk.telegraphDuration > 0) {
          const teleDur =
            m.isBoss && m.bossPhase === 2
              ? Math.max(0.2, atk.telegraphDuration * 0.85)
              : atk.telegraphDuration;
          m.telegraph = {
            attackId: atk.id,
            kind: 'melee',
            remaining: teleDur,
            duration: teleDur,
            angle: angleToPlayer,
            targetX: p.x,
            targetY: p.y,
            range: atk.range,
            spread: atk.spread,
            element: atk.element,
          };
          this.emit({
            type: 'telegraph_started',
            kind: 'melee',
            x: m.x,
            y: m.y,
            element: atk.element,
            isBoss: m.isBoss,
          });
          return;
        }
        m.attackAnimTimer = m.isBoss ? 0.42 : 0.24;
        m.attackAngle = angleToPlayer;
        const dmgScale =
          this.getVeteranDamageScale() *
          (m.eliteAffix ? 1.18 : 1.0) *
          (m.isBoss && m.bossPhase === 2 ? 1.18 : 1.0);
        const raw = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * dmgScale);
        const dealt = applyDamageToPlayer(this, raw, atk.element, true, def.name, m.id);
        if (dealt > 0 && hasEliteAffix(m, 'vampiric')) {
          const leech = Math.max(4, Math.round(dealt * 0.35));
          m.hp = Math.min(m.maxHp, m.hp + leech);
          this.emit({ type: 'heal', target: 'monster', x: m.x, y: m.y, amount: leech });
        }
        if (dealt > 0 && atk.appliesStatus) {
          applyStatus(
            p.statuses,
            atk.appliesStatus.type,
            atk.appliesStatus.duration,
            atk.appliesStatus.magnitude,
          );
        }
        return;
      }

      // Non-melee signature attacks require LoS and start a readable telegraph
      if (!this.map.hasLineOfSight(m.x, m.y, p.x, p.y)) continue;

      m.attackCooldowns[atk.id] = atk.cooldown;
      const teleDur =
        m.isBoss && m.bossPhase === 2
          ? Math.min(atk.telegraphDuration, Math.max(0.28, atk.telegraphDuration * 0.84))
          : atk.telegraphDuration;
      m.telegraph = {
        attackId: atk.id,
        kind: atk.kind,
        remaining: teleDur,
        duration: teleDur,
        angle: angleToPlayer,
        targetX: p.x,
        targetY: p.y,
        range: atk.range,
        spread: atk.spread,
        element: atk.element,
      };
      this.emit({
        type: 'telegraph_started',
        kind: atk.kind,
        x: m.x,
        y: m.y,
        element: atk.element,
        isBoss: m.isBoss,
      });
      return;
    }
  }

  private executeTelegraphedMonsterAttack(
    m: MonsterEntity,
    telegraph: NonNullable<MonsterEntity['telegraph']>,
  ): void {
    const def = getMonsterDef(m.defId);
    const atk = def.attacks.find((a) => a.id === telegraph.attackId);
    if (!atk) return;
    m.attackAnimTimer = m.isBoss ? 0.55 : 0.3;
    m.attackAngle = telegraph.angle;
    const p = this.player;

    if (atk.kind === 'melee') {
      const dist = Math.hypot(p.x - m.x, p.y - m.y);
      // Generous dodgeable reach: stepping out of atk.range + p.radius + 14 avoids the telegraphed heavy strike!
      if (dist <= atk.range + p.radius + 14) {
        const dmgScale =
          this.getVeteranDamageScale() *
          (m.eliteAffix ? 1.18 : 1.0) *
          (m.isBoss && m.bossPhase === 2 ? 1.18 : 1.0);
        const raw = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * dmgScale);
        const dealt = applyDamageToPlayer(this, raw, atk.element, true, def.name, m.id);
        if (dealt > 0 && hasEliteAffix(m, 'vampiric')) {
          const leech = Math.max(4, Math.round(dealt * 0.35));
          m.hp = Math.min(m.maxHp, m.hp + leech);
          this.emit({ type: 'heal', target: 'monster', x: m.x, y: m.y, amount: leech });
        }
        if (dealt > 0 && atk.appliesStatus) {
          applyStatus(
            p.statuses,
            atk.appliesStatus.type,
            atk.appliesStatus.duration,
            atk.appliesStatus.magnitude,
          );
        }
      }
      return;
    }

    if (atk.kind === 'fire_wave') {
      this.emit({
        type: 'monster_wave_fired',
        x: m.x,
        y: m.y,
        angle: telegraph.angle,
        range: atk.range,
        spread: atk.spread,
        element: atk.element,
      });

      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= atk.range + p.radius) {
        const angleToP = Math.atan2(dy, dx);
        const delta = Math.abs(normalizeAngle(angleToP - telegraph.angle));
        if (delta <= atk.spread && this.map.hasLineOfSight(m.x, m.y, p.x, p.y)) {
          const dmgScale =
            this.getVeteranDamageScale() *
            (m.eliteAffix ? 1.15 : 1.0) *
            (m.isBoss && m.bossPhase === 2 ? 1.15 : 1.0);
          const raw = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * dmgScale);
          const waveNoun =
            atk.element === 'death'
              ? 'Death Wave'
              : atk.element === 'earth'
                ? 'Venom Wave'
                : atk.element === 'energy'
                  ? 'Arcane Wave'
                  : 'Fire Wave';
          const dealt = applyDamageToPlayer(this, raw, atk.element, false, `${def.name}'s ${waveNoun}`);
          if (dealt > 0 && atk.appliesStatus) {
            applyStatus(
              p.statuses,
              atk.appliesStatus.type,
              atk.appliesStatus.duration,
              atk.appliesStatus.magnitude,
            );
          }
        }
      }
      return;
    }

    if (atk.kind === 'projectile') {
      const isArrow = atk.element === 'physical';
      const isEnergy = atk.element === 'energy';
      const sealProjMult = computeSealModifiers(this.activeSeals).monsterProjSpeedMult;
      const speed = (isArrow ? 385 : 325) * sealProjMult;
      const dmgScale =
        this.getVeteranDamageScale() *
        (m.eliteAffix ? 1.15 : 1.0) *
        (m.isBoss && m.bossPhase === 2 ? 1.15 : 1.0);
      const raw = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * dmgScale);
      const attackNoun = isArrow ? 'Bolt' : isEnergy ? 'Arcane Orb' : 'Fireball';
      // Predictive Lead-Aim (Milestone 6.0A/B): punishes lazy circular kiting (80% under Seal of the Hunter!)
      const curDist = Math.hypot(p.x - m.x, p.y - m.y);
      const travelTime = Math.min(0.85, curDist / Math.max(1, speed));
      const baseLead = Math.min(0.72, 0.45 + (this.floor.floorNumber - 1) * 0.08);
      const leadFactor = Math.max(baseLead, computeSealModifiers(this.activeSeals).leadAimFloor);
      const leadX = p.x + p.vx * travelTime * leadFactor;
      const leadY = p.y + p.vy * travelTime * leadFactor;
      const fireAngle = Math.atan2(leadY - m.y, leadX - m.x);
      this.spawnProjectile({
        owner: 'monster',
        x: m.x,
        y: m.y,
        vx: Math.cos(fireAngle) * speed,
        vy: Math.sin(fireAngle) * speed,
        radius: isArrow ? 7 : 10,
        damage: raw,
        element: atk.element,
        remainingDist: atk.range + 75,
        colorHex: isArrow ? '#D97706' : isEnergy ? '#9B5DE5' : '#F26419',
        glowHex: isArrow ? '#FEF08A' : isEnergy ? '#E9D5FF' : '#FFE066',
        kind: isArrow ? 'arrow' : 'fireball',
        sourceName: `${def.name}'s ${attackNoun}`,
      });
      return;
    }

    if (atk.kind === 'mana_drain') {
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      if (Math.hypot(dx, dy) <= atk.range + 35 && this.map.hasLineOfSight(m.x, m.y, p.x, p.y)) {
        const drain = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * this.getVeteranDamageScale());
        applyManaDrainToPlayer(this, drain, def.name);
        if (atk.appliesStatus) {
          applyStatus(
            p.statuses,
            atk.appliesStatus.type,
            atk.appliesStatus.duration,
            atk.appliesStatus.magnitude,
          );
        }
      }
      return;
    }

    if (atk.kind === 'life_drain') {
      const dx = p.x - m.x;
      const dy = p.y - m.y;
      if (Math.hypot(dx, dy) <= atk.range + 32 && this.map.hasLineOfSight(m.x, m.y, p.x, p.y)) {
        const dmgScale =
          (this.floor.floorNumber <= 4 ? 1.0 : 1 + (this.floor.floorNumber - 4) * 0.12) *
          (m.eliteAffix ? 1.15 : 1.0) *
          (m.isBoss && m.bossPhase === 2 ? 1.12 : 1.0);
        const raw = Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * dmgScale);
        const dealt = applyDamageToPlayer(this, raw, 'death', false, `${def.name}'s Life Drain`);
        if (dealt > 0) {
          const heal = Math.round(dealt * 0.35);
          m.hp = Math.min(m.maxHp, m.hp + heal);
          this.emit({ type: 'heal', target: 'monster', x: m.x, y: m.y, amount: heal });
        }
      }
      return;
    }

    if (atk.kind === 'invisibility_blink') {
      const fromX = m.x;
      const fromY = m.y;
      applyStatus(m.statuses, 'invisible', atk.appliesStatus?.duration ?? 3.4, 1);
      const ang = Math.atan2(m.y - p.y, m.x - p.x) + (this.rng.chance(0.5) ? 1.15 : -1.15);
      const targetPos = { x: p.x + Math.cos(ang) * 145, y: p.y + Math.sin(ang) * 145 };
      this.map.resolveCircleCollision(targetPos, m.radius);
      m.x = targetPos.x;
      m.y = targetPos.y;
      if (p.lockedTargetId === m.id) p.lockedTargetId = null;
      this.emit({ type: 'monster_vanished', x: fromX, y: fromY, toX: m.x, toY: m.y });
      return;
    }

    if (atk.kind === 'poison_field') {
      this.groundFields.push({
        id: this.nextEntityId++,
        owner: 'monster',
        x: telegraph.targetX,
        y: telegraph.targetY,
        radius: atk.spread,
        element: atk.element,
        damagePerTick: Math.round(this.rng.range(atk.minDamage, atk.maxDamage) * this.getVeteranDamageScale()),
        tickInterval: 0.75,
        tickTimer: 0.05,
        remaining: 5.5,
        appliesStatus: atk.appliesStatus,
      });
      return;
    }

    if (atk.kind === 'haste_burst' && atk.appliesStatus) {
      applyStatus(
        m.statuses,
        atk.appliesStatus.type,
        atk.appliesStatus.duration,
        atk.appliesStatus.magnitude,
      );
      return;
    }

    if (atk.kind === 'summon' && atk.summonMonsterId) {
      const count = atk.summonCount ?? 1;
      for (let i = 0; i < count; i++) {
        if (this.monsters.length >= 65) break;
        const a = this.rng.range(0, Math.PI * 2);
        const sx = m.x + Math.cos(a) * (m.radius + 26);
        const sy = m.y + Math.sin(a) * (m.radius + 26);
        this.spawnMonster(atk.summonMonsterId, sx, sy);
      }
    }
  }

  /**
   * Hard Tibia body-blocking separation:
   * Monsters cannot stack onto one point or phase through the player,
   * creating genuine trapping ("boxed in") danger in tight passages.
   */
  private resolveHardBodyBlocking(): void {
    const p = this.player;

    // 1. Monster vs Monster separation
    for (let i = 0; i < this.monsters.length; i++) {
      const a = this.monsters[i]!;
      if (a.hp <= 0) continue;

      const neighbors = this.spatialHash.queryRadius(a.x, a.y, a.radius + 28, this.queryScratch);
      for (let j = 0; j < neighbors.length; j++) {
        const b = neighbors[j]!;
        if (b.id <= a.id || b.hp <= 0) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;

        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const overlap = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      }
    }

    // 2. Player vs Monster hard body-blocking
    const nearPlayer = this.spatialHash.queryRadius(p.x, p.y, p.radius + 36, this.queryScratch);
    for (let i = 0; i < nearPlayer.length; i++) {
      const m = nearPlayer[i]!;
      if (m.hp <= 0) continue;

      const dx = p.x - m.x;
      const dy = p.y - m.y;
      const minDist = p.radius + m.radius;
      const distSq = dx * dx + dy * dy;

      if (distSq < minDist * minDist) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = minDist - dist;
        const nx = dx / dist;
        const ny = dy / dist;
        // Player gets pushed back firmly (heavy monsters / bosses barely budge)
        const playerShare = m.isBoss ? 0.92 : 0.72;
        p.x += nx * overlap * playerShare;
        p.y += ny * overlap * playerShare;
        m.x -= nx * overlap * (1 - playerShare);
        m.y -= ny * overlap * (1 - playerShare);
      }
    }

    // Keep player out of walls after body-block pushes
    this.map.resolveCircleCollision(p, p.radius);
  }

  spawnProjectile(proj: Omit<ProjectileEntity, 'id'>): void {
    this.projectiles.push({
      id: this.nextEntityId++,
      ...proj,
    });
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i]!;
      const stepX = proj.vx * dt;
      const stepY = proj.vy * dt;
      proj.x += stepX;
      proj.y += stepY;
      proj.remainingDist -= Math.hypot(stepX, stepY);

      // Wall impact
      const { tx, ty } = this.map.worldToTile(proj.x, proj.y);
      if (proj.remainingDist <= 0 || this.map.isTileBlocked(tx, ty)) {
        this.projectiles.splice(i, 1);
        continue;
      }

      if (proj.owner === 'player') {
        tryBreakBarrelsInArea(this, proj.x, proj.y, proj.radius + 6);
        const hits = this.spatialHash.queryRadius(proj.x, proj.y, proj.radius, this.queryScratch);
        if (hits.length > 0) {
          const angle = Math.atan2(proj.vy, proj.vx);
          const kb = proj.kind === 'sd' ? 140 : 60;
          if (proj.piercing) {
            proj.hitIds ??= [];
            for (const target of hits) {
              if (proj.hitIds.includes(target.id)) continue;
              proj.hitIds.push(target.id);
              const dealt = applyDamageToMonster(this, target, proj.damage, proj.element, angle, kb, Boolean(proj.crit));
              if (dealt > 0 && proj.element === 'earth') {
                applyStatus(target.statuses, 'resist_shred', 5.0, 0.2);
              }
              if (dealt > 0 && proj.appliesStatus) {
                applyStatus(
                  target.statuses,
                  proj.appliesStatus.type,
                  proj.appliesStatus.duration,
                  proj.appliesStatus.magnitude,
                );
              }
              if (dealt > 0) {
                this.trySanctifiedRicochet(proj, target);
                this.handleUniqueProjectileHit(proj, target, Boolean(proj.crit));
              }
            }
          } else {
            const target = hits[0]!;
            let dmg = proj.damage;
            if (proj.volleyCastId !== undefined) {
              const hitSet = this.volleyHits.get(proj.volleyCastId);
              if (hitSet) {
                if (hitSet.has(target.id)) {
                  dmg = Math.max(1, Math.round(dmg * 0.35));
                } else {
                  hitSet.add(target.id);
                }
              }
            }
            // Diagonal Duelist applies to projectile spells hitting Elites/Bosses too!
            let projIsCrit = Boolean(proj.crit);
            if (!projIsCrit) {
              const diagBonus = evaluateDiagonalDuelist(this, target);
              if (diagBonus > 0 && this.rng.chance(diagBonus)) {
                projIsCrit = true;
                dmg = Math.round(dmg * 1.6);
              }
            }
            let dealt = 0;
            if (proj.hybridElement) {
              const physPart = Math.round(dmg * 0.7);
              const elemPart = Math.max(1, dmg - physPart);
              dealt += applyDamageToMonster(
                this,
                target,
                physPart,
                proj.element,
                angle,
                kb,
                projIsCrit,
              );
              if (target.hp > 0) {
                dealt += applyDamageToMonster(this, target, elemPart, proj.hybridElement, angle, 0, projIsCrit);
              }
            } else {
              dealt = applyDamageToMonster(
                this,
                target,
                dmg,
                proj.element,
                angle,
                kb,
                projIsCrit,
              );
            }
            if (dealt > 0 && proj.element === 'earth') {
              applyStatus(target.statuses, 'resist_shred', 5.0, 0.2);
            }
            if (dealt > 0 && proj.appliesStatus) {
              applyStatus(
                target.statuses,
                proj.appliesStatus.type,
                proj.appliesStatus.duration,
                proj.appliesStatus.magnitude,
              );
            }
            if (dealt > 0) {
              this.trySanctifiedRicochet(proj, target);
              this.handleUniqueProjectileHit(proj, target, projIsCrit);
            }
            this.projectiles.splice(i, 1);
          }
        }
      } else {
        const dx = p.x - proj.x;
        const dy = p.y - proj.y;
        const hitRad = p.radius + proj.radius;
        if (dx * dx + dy * dy <= hitRad * hitRad) {
          applyDamageToPlayer(
            this,
            proj.damage,
            proj.element,
            false,
            proj.sourceName ?? 'Monster Projectile',
          );
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private trySanctifiedRicochet(proj: ProjectileEntity, hitTarget: MonsterEntity): void {
    if ((this.player.upgradeStacks['keystone_sanctified_ricochet'] ?? 0) <= 0) return;
    if (!proj.crit || proj.ricochetDone) return;
    if (proj.kind !== 'arrow' && proj.element !== 'holy') return;

    let best: MonsterEntity | null = null;
    let bestDistSq = 175 * 175;
    for (const m of this.monsters) {
      if (m.id === hitTarget.id || m.hp <= 0 || hasStatus(m.statuses, 'invisible')) continue;
      const dx = m.x - hitTarget.x;
      const dy = m.y - hitTarget.y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq && this.map.hasLineOfSight(hitTarget.x, hitTarget.y, m.x, m.y)) {
        bestDistSq = dSq;
        best = m;
      }
    }
    if (!best) return;

    const ang = Math.atan2(best.y - hitTarget.y, best.x - hitTarget.x);
    const speed = Math.max(420, Math.hypot(proj.vx, proj.vy));
    this.spawnProjectile({
      owner: 'player',
      x: hitTarget.x,
      y: hitTarget.y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      radius: proj.radius,
      damage: Math.max(1, Math.round(proj.damage * 0.75)),
      element: proj.element,
      remainingDist: Math.sqrt(bestDistSq) + 60,
      colorHex: '#FEF08A',
      glowHex: '#FACC15',
      kind: proj.kind,
      hybridElement: proj.hybridElement,
      crit: false,
      ricochetDone: true,
      appliesStatus: proj.appliesStatus,
    });
    this.emit({
      type: 'keystone_proc',
      keystoneId: 'keystone_sanctified_ricochet',
      name: 'RICOCHET!',
      x: hitTarget.x,
      y: hitTarget.y,
      colorHex: '#facc15',
      range: 48,
    });
  }

  /**
   * Resolves projectile-triggered Build-Defining Class Uniques:
   * - Mantle of Chain Conduit: Energy bolts chain to 2 extra targets at 65% DMG
   * - Whispering Caltrop Quiver: plants Holy Caltrop Mines on hit; critting chilled/snared foes detonates all nearby mines!
   * - Dawnbreaker Spear: spawns a 3s Holy Ground trail burning foes & granting Paladin +20% speed!
   */
  private handleUniqueProjectileHit(
    proj: ProjectileEntity,
    hitTarget: MonsterEntity,
    wasCrit: boolean,
  ): void {
    const p = this.player;
    const stats = computePlayerStats(p);

    // 1. Mantle of Chain Conduit (Sorcerer Armor Unique)
    if (
      stats.activeUniques.includes('mantle_of_chain_conduit') &&
      proj.kind === 'bolt' &&
      proj.element === 'energy' &&
      !proj.ricochetDone
    ) {
      const chainPool = this.monsters
        .filter(
          (m) =>
            m.id !== hitTarget.id &&
            m.hp > 0 &&
            !hasStatus(m.statuses, 'invisible') &&
            Math.hypot(m.x - hitTarget.x, m.y - hitTarget.y) <= 175,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - hitTarget.x, a.y - hitTarget.y) -
            Math.hypot(b.x - hitTarget.x, b.y - hitTarget.y),
        )
        .slice(0, 2);
      const chainDmg = Math.max(8, Math.round(proj.damage * 0.65));
      for (const next of chainPool) {
        const ang = Math.atan2(next.y - hitTarget.y, next.x - hitTarget.x);
        applyDamageToMonster(this, next, chainDmg, 'energy', ang, 35, false, true);
      }
      if (chainPool.length > 0) {
        this.emit({
          type: 'keystone_proc',
          keystoneId: 'unique_chain_conduit',
          name: 'CHAIN CONDUIT!',
          x: hitTarget.x,
          y: hitTarget.y,
          colorHex: '#38bdf8',
          range: 140,
        });
      }
    }

    // 2. Whispering Caltrop Quiver (Paladin Offhand Unique)
    if (stats.activeUniques.includes('whispering_caltrop_quiver') && proj.kind === 'arrow') {
      const mines = this.groundFields.filter((f) => f.owner === 'player' && f.kind === 'caltrop_mine');
      const isSnared = hasStatus(hitTarget.statuses, 'chill') || hasStatus(hitTarget.statuses, 'paralyze');
      if (wasCrit && isSnared && mines.length > 0) {
        let detonated = 0;
        for (let k = this.groundFields.length - 1; k >= 0; k--) {
          const mf = this.groundFields[k]!;
          if (mf.owner !== 'player' || mf.kind !== 'caltrop_mine') continue;
          if (Math.hypot(mf.x - hitTarget.x, mf.y - hitTarget.y) > 195) continue;
          detonated += 1;
          const blast = this.spatialHash.queryRadius(mf.x, mf.y, 105, this.queryScratch);
          const blastDmg = Math.max(45, Math.round(proj.damage * 1.45));
          for (const bm of blast) {
            if (bm.hp <= 0) continue;
            const bAng = Math.atan2(bm.y - mf.y, bm.x - mf.x);
            applyDamageToMonster(this, bm, blastDmg, 'holy', bAng, 95, true, true);
          }
          this.groundFields.splice(k, 1);
        }
        if (detonated > 0) {
          this.emit({
            type: 'keystone_proc',
            keystoneId: 'unique_caltrop_blast',
            name: `CALTROP BLAST ×${detonated}!`,
            x: hitTarget.x,
            y: hitTarget.y,
            colorHex: '#f59e0b',
            range: 120,
          });
        }
      } else {
        if (mines.length >= 8) {
          const oldestIdx = this.groundFields.indexOf(mines[0]!);
          if (oldestIdx >= 0) this.groundFields.splice(oldestIdx, 1);
        }
        this.groundFields.push({
          id: this.nextEntityId++,
          owner: 'player',
          kind: 'caltrop_mine',
          x: hitTarget.x,
          y: hitTarget.y,
          radius: 36,
          element: 'holy',
          damagePerTick: Math.max(24, Math.round(proj.damage * 0.85)),
          tickInterval: 0.4,
          tickTimer: 0.55,
          remaining: 7.0,
          appliesStatus: { type: 'chill', duration: 2.2, magnitude: 0.3 },
        });
      }
    }

    // 3. Dawnbreaker Spear (Paladin 1H Weapon Unique): leaves 3s Holy Ground trail!
    if (stats.activeUniques.includes('dawnbreaker_spear') && proj.kind === 'arrow') {
      const trails = this.groundFields.filter((f) => f.owner === 'player' && f.kind === 'holy_ground');
      if (trails.length >= 5) {
        const oldestIdx = this.groundFields.indexOf(trails[0]!);
        if (oldestIdx >= 0) this.groundFields.splice(oldestIdx, 1);
      }
      this.groundFields.push({
        id: this.nextEntityId++,
        owner: 'player',
        kind: 'holy_ground',
        x: hitTarget.x,
        y: hitTarget.y,
        radius: 44,
        element: 'holy',
        damagePerTick: Math.max(14, Math.round(proj.damage * 0.32)),
        tickInterval: 0.6,
        tickTimer: 0.15,
        remaining: 3.0,
      });
    }
  }

  private updateGroundFields(dt: number): void {
    const p = this.player;
    for (let i = this.groundFields.length - 1; i >= 0; i--) {
      const f = this.groundFields[i]!;
      f.remaining -= dt;
      f.tickTimer -= dt;

      if (f.tickTimer <= 0) {
        f.tickTimer = f.tickInterval;
        if (f.owner === 'monster') {
          const dx = p.x - f.x;
          const dy = p.y - f.y;
          if (dx * dx + dy * dy <= (f.radius + p.radius) * (f.radius + p.radius)) {
            const fieldLabel = f.element === 'fire' ? 'Magma Pool' : 'Poison Field';
            const dealt = applyDamageToPlayer(this, f.damagePerTick, f.element, false, fieldLabel);
            if (dealt > 0 && f.appliesStatus) {
              applyStatus(
                p.statuses,
                f.appliesStatus.type,
                f.appliesStatus.duration,
                f.appliesStatus.magnitude,
              );
            }
          }
        } else {
          // Player-owned Unique ground fields (Holy Ground, Plaguewalker Venom-Frost Trail, Caltrop Mines)
          if (f.kind === 'holy_ground') {
            if (Math.hypot(p.x - f.x, p.y - f.y) <= f.radius + p.radius) {
              applyStatus(p.statuses, 'haste', 0.85, 0.2);
            }
            const targets = this.spatialHash.queryRadius(f.x, f.y, f.radius, this.queryScratch);
            for (const m of targets) {
              if (m.hp <= 0) continue;
              applyDamageToMonster(this, m, f.damagePerTick, 'holy', 0, 0, false, true);
            }
          } else if (f.kind === 'plague_trail') {
            const targets = this.spatialHash.queryRadius(f.x, f.y, f.radius, this.queryScratch);
            for (const m of targets) {
              if (m.hp <= 0) continue;
              const dealt = applyDamageToMonster(this, m, f.damagePerTick, 'earth', 0, 0, false, true);
              if (dealt > 0 && m.hp > 0) {
                applyStatus(m.statuses, 'poison', 3.5, Math.max(8, Math.round(f.damagePerTick * 0.7)));
                applyStatus(m.statuses, 'chill', 2.0, 0.35);
              }
            }
          } else if (f.kind === 'caltrop_mine' && f.remaining < 6.45) {
            const stepped = this.spatialHash.queryRadius(f.x, f.y, f.radius, this.queryScratch);
            if (stepped.some((m) => m.hp > 0)) {
              const blast = this.spatialHash.queryRadius(f.x, f.y, 76, this.queryScratch);
              for (const m of blast) {
                if (m.hp <= 0) continue;
                const ang = Math.atan2(m.y - f.y, m.x - f.x);
                const dealt = applyDamageToMonster(this, m, f.damagePerTick, 'holy', ang, 60, false, true);
                if (dealt > 0 && m.hp > 0 && f.appliesStatus) {
                  applyStatus(
                    m.statuses,
                    f.appliesStatus.type,
                    f.appliesStatus.duration,
                    f.appliesStatus.magnitude,
                  );
                }
              }
              this.groundFields.splice(i, 1);
              continue;
            }
          }
        }
      }

      if (f.remaining <= 0) {
        this.groundFields.splice(i, 1);
      }
    }
  }

  private updateDelayedHazards(dt: number): void {
    const p = this.player;
    // Tick delayed Arch-Lich Soul Orb volleys (0.45s fair melee dodge window!)
    for (let i = this.pendingBossOrbs.length - 1; i >= 0; i--) {
      const o = this.pendingBossOrbs[i]!;
      o.remaining -= dt;
      if (o.remaining <= 0) {
        const orbCount = 6;
        for (let k = 0; k < orbCount; k++) {
          const a = o.offset + (k * Math.PI * 2) / orbCount;
          this.projectiles.push({
            id: this.nextEntityId++,
            owner: 'monster',
            x: o.x + Math.cos(a) * (o.radius + 14),
            y: o.y + Math.sin(a) * (o.radius + 14),
            vx: Math.cos(a) * 168,
            vy: Math.sin(a) * 168,
            radius: 10,
            damage: Math.round(44 * this.getVeteranDamageScale()),
            element: 'death',
            remainingDist: 380,
            colorHex: '#a855f7',
            glowHex: '#f5d0fe',
            kind: 'sd',
            sourceName: `${o.bossName}'s Soul Orb`,
          });
        }
        this.pendingBossOrbs.splice(i, 1);
      }
    }

    for (let i = this.delayedHazards.length - 1; i >= 0; i--) {
      const h = this.delayedHazards[i]!;
      h.remaining -= dt;
      if (h.remaining <= 0) {
        const shape = h.shape ?? 'circle';
        let hit = false;
        const dx = p.x - h.x;
        const dy = p.y - h.y;
        const dist = Math.hypot(dx, dy);

        if (shape === 'circle') {
          hit = dist <= h.radius + p.radius;
        } else if (shape === 'donut') {
          const inner = h.innerRadius ?? 72;
          hit = dist >= Math.max(0, inner - p.radius * 0.4) && dist <= h.radius + p.radius;
        } else if (shape === 'safe_nova') {
          const safeR = h.innerRadius ?? 124;
          hit = dist > safeR - p.radius * 0.25 && dist <= h.radius + p.radius;
        } else if (shape === 'beam') {
          const ang = h.angle ?? 0;
          const len = h.length ?? h.radius;
          const hw = h.halfWidth ?? 18;
          const startOff = h.startOffset ?? 0;
          const ux = Math.cos(ang);
          const uy = Math.sin(ang);
          const along = dx * ux + dy * uy;
          const perp = Math.abs(-dx * uy + dy * ux);
          hit = along >= startOff - p.radius * 0.35 && along <= len + p.radius && perp <= hw + p.radius;
        }

        if (hit) {
          applyDamageToPlayer(this, h.damage, h.element, false, h.label);
        }
        // Floor -3 Basalt Magma Vents also scorch non-fire monsters caught in the eruption!
        if (h.hitsMonsters) {
          const monsterDmg = Math.round(h.damage * 1.5);
          for (const m of this.monsters) {
            if (m.hp <= 0) continue;
            const md = Math.hypot(m.x - h.x, m.y - h.y);
            if (md <= h.radius + m.radius) {
              const ang = Math.atan2(m.y - h.y, m.x - h.x);
              applyDamageToMonster(this, m, monsterDmg, h.element, ang, 80, false, true);
            }
          }
        }
        if (h.spawnMagmaPool) {
          this.groundFields.push({
            id: this.nextEntityId++,
            owner: 'monster',
            x: h.x,
            y: h.y,
            radius: Math.max(34, h.radius * 0.78),
            element: 'fire',
            damagePerTick: 16 + this.floor.floorNumber * 6,
            tickInterval: 0.75,
            tickTimer: 0.3,
            remaining: 4.5,
            appliesStatus: { type: 'burn', duration: 3.5, magnitude: 10 },
          });
        }
        this.emit({
          type: 'molten_explosion',
          x: h.x,
          y: h.y,
          radius: shape === 'beam' ? (h.halfWidth ?? 20) * 2.2 : h.radius,
          shape,
          element: h.element,
          innerRadius: h.innerRadius,
          angle: h.angle,
          length: h.length,
          startOffset: h.startOffset,
        });
        this.delayedHazards.splice(i, 1);
      }
    }
  }

  triggerBossPhase2(boss: MonsterEntity): void {
    if (!boss.isBoss || boss.bossPhase === 2) return;
    boss.bossPhase = 2;
    boss.phaseInvulnTimer = 1.1;
    boss.phasePatternStep = 0;
    boss.phasePatternCooldown = 6.2;
    boss.telegraph = null;
    const def = getMonsterDef(boss.defId);
    for (const k of Object.keys(boss.attackCooldowns)) {
      boss.attackCooldowns[k] = (boss.attackCooldowns[k] ?? 0) * 0.45;
    }
    this.emit({ type: 'boss_phase2', monsterId: boss.defId, name: def.name, x: boss.x, y: boss.y });

    const patternNote =
      boss.defId === 'cinderlord'
        ? 'Rotating Cross-Inferno Beams unleashed!'
        : boss.defId === 'arch_lich'
          ? 'Expanding Ring-of-Death & Soul Orbs awakened!'
          : boss.defId === 'pyre_wyrm'
            ? '5-Tile Magma Meteor Salvo rains down!'
            : 'Shrinking Safe-Zone Nova & Twin Hell-Cross — step inside the sanctuary ring!';

    this.emit({
      type: 'server_log',
      tone: 'raid',
      text: `${def.name.toUpperCase()} ENRAGES (PHASE II)! ${patternNote}`,
    });

    // Classic necromantic / demonic Phase II reinforcements alongside signature arena patterns!
    const minionId =
      boss.defId === 'arch_lich'
        ? 'skeleton'
        : boss.defId === 'abyssal_overlord'
          ? 'hellhound'
          : null;
    if (minionId) {
      for (let i = 0; i < 2; i++) {
        if (this.monsters.length >= 65) break;
        const a = this.rng.range(0, Math.PI * 2);
        this.spawnMonster(minionId, boss.x + Math.cos(a) * 56, boss.y + Math.sin(a) * 56);
      }
    }
    // Seal of the Enraged Sovereign: Bosses summon an Elite Champion bodyguard on Phase II!
    if (computeSealModifiers(this.activeSeals).bossEliteGuard && this.monsters.length < 65) {
      const guardId =
        boss.defId === 'cinderlord'
          ? 'dragon'
          : boss.defId === 'arch_lich'
            ? 'vampire'
            : boss.defId === 'pyre_wyrm'
              ? 'magma_elemental'
              : 'hellhound';
      const a = this.rng.range(0, Math.PI * 2);
      this.spawnEliteMonster(guardId, boss.x + Math.cos(a) * 72, boss.y + Math.sin(a) * 72, 'hasted');
    }

    // Immediately prime the signature Phase II telegraphed arena pattern!
    this.triggerBossPhase2Pattern(boss);
  }

  /**
   * Unleashes each Floor Raid Boss's signature telegraphed Phase II arena mechanic:
   * - Cinderlord: Rotating 4-way Cross-Inferno Beams (alternates cardinal/diagonal!)
   * - Arch-Lich Malakor: Expanding Ring-of-Death Donut + 6 radial Soul Orbs
   * - Pyre Wyrm Ignis: 5-Tile Staggered Magma Meteor Salvo leaving burning pools
   * - Abyssal Overlord: Shrinking Safe-Zone Sanctuary Nova + Twin Hell-Cross
   */
  triggerBossPhase2Pattern(boss: MonsterEntity): void {
    const def = getMonsterDef(boss.defId);
    const step = boss.phasePatternStep ?? 0;
    boss.phasePatternStep = step + 1;
    boss.attackAnimTimer = 0.6;
    // Milestone 6.0A: Scale Boss Phase II arena hazards (1.65x * veteran floor scale) so telegraphs are truly lethal!
    const hazScale = 1.65 * this.getVeteranDamageScale();

    if (boss.defId === 'cinderlord') {
      const baseAngle = (step % 2) * (Math.PI / 4);
      for (let i = 0; i < 4; i++) {
        const a = baseAngle + i * (Math.PI / 2);
        this.delayedHazards.push({
          id: this.nextEntityId++,
          x: boss.x,
          y: boss.y,
          radius: 330,
          shape: 'beam',
          angle: a,
          length: 330,
          halfWidth: 18,
          startOffset: Math.max(24, boss.radius - 4),
          remaining: 1.12,
          duration: 1.12,
          damage: Math.round(62 * hazScale),
          element: 'fire',
          label: `${def.name}'s Cross-Inferno Beam`,
        });
      }
      this.emit({ type: 'boss_pattern_fired', pattern: 'cross_beams', x: boss.x, y: boss.y, element: 'fire' });
      return;
    }

    if (boss.defId === 'arch_lich') {
      this.delayedHazards.push({
        id: this.nextEntityId++,
        x: boss.x,
        y: boss.y,
        radius: 196,
        innerRadius: 72,
        shape: 'donut',
        remaining: 1.18,
        duration: 1.18,
        damage: Math.round(82 * hazScale),
        element: 'death',
        label: `${def.name}'s Ring of Death`,
      });
      // Give melee players a fair 0.45s windup before 6 radial Soul Orbs launch!
      this.pendingBossOrbs.push({
        remaining: 0.45,
        x: boss.x,
        y: boss.y,
        radius: boss.radius,
        offset: step * 0.45,
        bossName: def.name,
      });
      this.emit({ type: 'boss_pattern_fired', pattern: 'death_ring', x: boss.x, y: boss.y, element: 'death' });
      return;
    }

    if (boss.defId === 'pyre_wyrm') {
      const p = this.player;
      const targets: Array<{ x: number; y: number }> = [{ x: p.x, y: p.y }];
      const baseA = Math.atan2(p.y - boss.y, p.x - boss.x);
      for (let i = 0; i < 4; i++) {
        const a = baseA + (i * Math.PI) / 2 + 0.35 * step;
        const dist = 88 + (i % 2) * 44;
        targets.push({
          x: Math.max(48, Math.min(this.map.widthPx - 48, p.x + Math.cos(a) * dist)),
          y: Math.max(48, Math.min(this.map.heightPx - 48, p.y + Math.sin(a) * dist)),
        });
      }
      targets.forEach((pt, idx) => {
        const dur = 0.88 + idx * 0.13;
        this.delayedHazards.push({
          id: this.nextEntityId++,
          x: pt.x,
          y: pt.y,
          radius: 54,
          shape: 'circle',
          remaining: dur,
          duration: dur,
          damage: Math.round(92 * hazScale),
          element: 'fire',
          label: `${def.name}'s Magma Meteor`,
          spawnMagmaPool: true,
        });
      });
      this.emit({ type: 'boss_pattern_fired', pattern: 'magma_salvo', x: p.x, y: p.y, element: 'fire' });
      return;
    }

    // Floor -4 Abyssal Overlord: Wide 124px Safe-Zone Sanctuary Nova + Staggered Twin Hell-Cross (+0.5s after Nova!)
    this.delayedHazards.push({
      id: this.nextEntityId++,
      x: boss.x,
      y: boss.y,
      radius: 380,
      innerRadius: 124,
      shape: 'safe_nova',
      remaining: 1.48,
      duration: 1.48,
      damage: Math.round(118 * hazScale),
      element: 'fire',
      label: `${def.name}'s Abyssal Nova`,
    });
    const crossBase = Math.PI / 4 + (step % 2) * (Math.PI / 4);
    for (let i = 0; i < 4; i++) {
      const a = crossBase + i * (Math.PI / 2);
      this.delayedHazards.push({
        id: this.nextEntityId++,
        x: boss.x,
        y: boss.y,
        radius: 360,
        shape: 'beam',
        angle: a,
        length: 360,
        halfWidth: 18,
        startOffset: Math.max(32, boss.radius - 4),
        remaining: 1.98,
        duration: 1.98,
        damage: Math.round(88 * hazScale),
        element: 'death',
        label: `${def.name}'s Twin Hell-Cross`,
      });
    }
    this.emit({ type: 'boss_pattern_fired', pattern: 'safe_nova', x: boss.x, y: boss.y, element: 'fire' });
  }

  handleMonsterKilled(m: MonsterEntity): void {
    const def = getMonsterDef(m.defId);
    const p = this.player;
    const sealMods = computeSealModifiers(this.activeSeals);
    this.totalKills += 1;
    p.killsThisFloor = (p.killsThisFloor ?? 0) + 1;
    this.runBestiaryKills[m.defId] = (this.runBestiaryKills[m.defId] ?? 0) + 1;
    const killStats = computePlayerStats(p);

    // Executioner's Cleaver (Knight Weapon Unique): slaying a stunned foe restores +1 Health Potion!
    if (
      killStats.activeUniques.includes('executioners_cleaver') &&
      hasStatus(m.statuses, 'paralyze')
    ) {
      addBackpackItem(this, 'health_potion', 1);
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: "Executioner's Cleaver: Stunned execution refilled +1 Health Potion!",
      });
    }

    // Rod of the Blighted Grove (Druid Weapon Unique): slaying Poisoned/Chilled foes erupts Blighted Treants (max 4)!
    if (
      killStats.activeUniques.includes('rod_of_the_blighted_grove') &&
      this.minions.length < 4 &&
      (hasStatus(m.statuses, 'poison') || hasStatus(m.statuses, 'chill'))
    ) {
      this.minions.push({
        id: this.nextEntityId++,
        kind: 'blighted_treant',
        x: m.x,
        y: m.y,
        radius: 15,
        hp: Math.round(140 + killStats.magicLevel * 5),
        maxHp: Math.round(140 + killStats.magicLevel * 5),
        remaining: 12.0,
        attackTimer: 0.35,
        damage: Math.max(22, Math.round(24 + killStats.magicLevel * 1.6)),
        facing: 'down',
      });
      this.emit({
        type: 'keystone_proc',
        keystoneId: 'unique_blighted_treant',
        name: 'BLIGHTED TREANT!',
        x: m.x,
        y: m.y,
        colorHex: '#84cc16',
        range: 64,
      });
    }
    const delveGoldMult = 1 + this.delveStreak * 0.25;
    const delveRareMult = 1 + this.delveStreak * 0.2;
    const rareLootMult =
      getBestiaryRareLootMult(m.defId, this.getSpeciesKills(m.defId)) *
      sealMods.rareLootMult *
      delveRareMult;

    if (p.lockedTargetId === m.id) p.lockedTargetId = null;

    if (m.cursedChestId !== undefined) {
      handleCursedGuardianKilled(this, m.cursedChestId);
    }

    // Track Abyssal Breach kills & Reward Tier progression (I -> IV)
    if (m.isBreachMob && this.breachEvent.active) {
      this.breachEvent.kills += 1;
      const k = this.breachEvent.kills;
      this.breachEvent.tier = k >= 22 ? 4 : k >= 14 ? 3 : k >= 6 ? 2 : 1;
    }

    // Kill leech upgrades + Seal of Arcane Drought (+12 MP) + Arcane Siphon Imbuement!
    const manaLeech = p.upgradeStacks['mana_leech'] ?? 0;
    const lifeLeech = p.upgradeStacks['life_leech'] ?? 0;
    const pStatsKill = computePlayerStats(p);
    const totalManaGain = manaLeech * 8 + sealMods.manaOnKill + pStatsKill.manaOnKill;
    if (totalManaGain > 0) p.mana = Math.min(p.maxMana, p.mana + totalManaGain);
    if (lifeLeech > 0) p.hp = Math.min(p.maxHp, p.hp + lifeLeech * 7);

    // Frost Shatter Keystone: slaying a Chilled foe shatters in a 95px Ice nova (55% max HP, capped 260 vs Bosses, no double-chain!)
    if (
      (p.upgradeStacks['keystone_frost_shatter'] ?? 0) > 0 &&
      hasStatus(m.statuses, 'chill') &&
      this.frostShatterDepth < 1
    ) {
      this.frostShatterDepth += 1;
      const shatterDmg = Math.max(24, Math.round(m.maxHp * 0.55));
      const nearby: MonsterEntity[] = [];
      this.spatialHash.queryRadius(m.x, m.y, 95, nearby);
      for (const other of nearby) {
        if (other.id === m.id || other.hp <= 0) continue;
        const ang = Math.atan2(other.y - m.y, other.x - m.x);
        const effDmg = other.isBoss ? Math.min(260, shatterDmg) : shatterDmg;
        const dealt = applyDamageToMonster(this, other, effDmg, 'ice', ang, 105, false, true);
        if (dealt > 0 && other.hp > 0) {
          applyStatus(other.statuses, 'chill', 2.4, 0.35);
        }
      }
      this.frostShatterDepth -= 1;
      this.emit({
        type: 'keystone_proc',
        keystoneId: 'keystone_frost_shatter',
        name: 'FROST SHATTER!',
        x: m.x,
        y: m.y,
        colorHex: '#38bdf8',
        range: 95,
      });
    }

    // Executioner's Momentum Keystone: slaying an Elite Champion or Cursed Guardian resets combat spell CDs & restores 35% MP!
    if (
      (p.upgradeStacks['keystone_executioner_momentum'] ?? 0) > 0 &&
      (Boolean(m.eliteAffix) || m.cursedChestId !== undefined)
    ) {
      p.groupCooldowns.attack = 0;
      for (const sid of Object.keys(p.spellCooldowns)) {
        const sp = SPELLS[sid];
        if (sp && sp.group === 'attack') {
          delete p.spellCooldowns[sid];
        }
      }
      const mpRestore = Math.round(p.maxMana * 0.35);
      p.mana = Math.min(p.maxMana, p.mana + mpRestore);
      this.emit({
        type: 'keystone_proc',
        keystoneId: 'keystone_executioner_momentum',
        name: 'MOMENTUM RESET!',
        x: p.x,
        y: p.y,
        colorHex: '#facc15',
        range: 76,
      });
    }

    // Spawn decaying corpse + emit death impact event
    this.emit({
      type: 'monster_killed',
      monsterDefId: m.defId,
      x: m.x,
      y: m.y,
      isBoss: Boolean(def.isBoss),
      bloodType: def.bloodType,
    });
    this.corpses.push({
      id: this.nextEntityId++,
      monsterDefId: m.defId,
      x: m.x,
      y: m.y,
      age: 0,
      maxAge: 28,
      bloodType: def.bloodType,
      bodyColor: def.bodyColor,
    });
    if (this.corpses.length > 90) this.corpses.shift();

    // Molten Elite telegraphed 1.2s death explosion!
    if (hasEliteAffix(m, 'molten')) {
      this.delayedHazards.push({
        id: this.nextEntityId++,
        x: m.x,
        y: m.y,
        radius: 76,
        remaining: 1.2,
        duration: 1.2,
        damage: 34 + this.floor.floorNumber * 12,
        element: 'fire',
        label: `Molten ${def.name}'s Death Nova`,
      });
    }

    // Covetous Treasure Goblin Loot Piñata Explosion!
    if (m.isTreasureGoblin) {
      const goblinIlvl =
        computeDropItemLevel(this.floor.floorNumber, { isElite: true, isTerrorized: this.isTerrorized }) +
        2 +
        this.atlasMods.eliteGoblinIlvlBonus;
      for (let g = 0; g < 4; g++) {
        const ang = (g * Math.PI) / 2 + this.rng.range(-0.3, 0.3);
        const burstGold = Math.round(
          this.rng.int(65, 110) *
            (1 + Math.max(0, this.floor.floorNumber - 1) * 0.25) *
            sealMods.goldMult *
            delveGoldMult,
        );
        this.spawnLootDrop(m.x + Math.cos(ang) * 26, m.y + Math.sin(ang) * 26, 'gold', burstGold, true);
      }
      const uniquePool = getClassUniqueIds();
      const rarePool =
        this.floor.floorNumber >= 3
          ? [
              'runed_plate_armor',
              'scepter_of_storms',
              'infernal_arbalest',
              'frostspire_rod',
              'abyssal_blade',
              'whispering_boots',
              'voidsilk_archrobe',
              'valkyrie_cuirass',
              'starfall_quiver',
              'elderwood_shroud',
            ]
          : [
              'fire_sword',
              'dragon_shield',
              'boots_of_haste',
              'time_ring',
              'stealth_ring',
              'stormcaller_vestments',
              'codex_of_the_tempest',
              'seraphim_scale_mail',
              'sanctified_bolt_case',
              'glacierhide_coat',
              'heartwood_chalice',
            ];
      // Guaranteed rolled Relic + second roll (Apex Predator guarantees Class Unique!)
      const drop1 = pickSmartBiasedRelic(rarePool, p.vocationId, () => this.rng.next(), 0.7);
      this.spawnLootDrop(m.x - 18, m.y - 12, drop1, 1, false, { itemLevel: goblinIlvl });
      this.emit({ type: 'loot_dropped', itemId: drop1, isRare: true, x: m.x - 18, y: m.y - 12 });

      const drop2Pool =
        this.atlasMods.apexPredator || this.rng.chance(0.42) ? uniquePool : rarePool;
      const drop2 = pickSmartBiasedRelic(drop2Pool, p.vocationId, () => this.rng.next(), 0.72);
      this.spawnLootDrop(m.x + 18, m.y - 12, drop2, 1, false, { itemLevel: goblinIlvl });
      this.emit({ type: 'loot_dropped', itemId: drop2, isRare: true, x: m.x + 18, y: m.y - 12 });

      const gobOrbs: string[] = [];
      if (!this.gauntletMeta) {
        if (this.atlasMods.apexPredator || this.rng.chance(0.85)) {
          this.orbsEarned.chaos_orb += 1;
          gobOrbs.push('+1 Chaos Orb');
        }
        if (this.rng.chance(this.atlasMods.apexPredator ? 0.65 : 0.35)) {
          this.orbsEarned.exalt_orb += 1;
          gobOrbs.push('+1 Exalt Slam');
        }
      }
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: `TREASURE GOBLIN SLAIN! Loot Piñata erupted — gold shower, 2 High-iLvl Relics${
          gobOrbs.length > 0 ? ` & ${gobOrbs.join(' ')}` : ''
        }!`,
      });
      this.grantXp(Math.round(def.xp * 1.5));
      return;
    }

    // Roll Gold & Tibia Loot (auto-merge nearby gold piles within 28px; Elites drop 3x gold & guaranteed Runes!)
    const lootSummary: string[] = [];
    const goldScale =
      (1 + Math.max(0, this.floor.floorNumber - 1) * 0.2) *
      (m.eliteAffix ? 3.0 : 1.0) *
      sealMods.goldMult *
      delveGoldMult;
    const gold = Math.round(this.rng.int(def.goldMin, def.goldMax) * goldScale);
    if (gold > 0) {
      lootSummary.push(`${gold} gold coins`);
      const gx = m.x + this.rng.range(-10, 10);
      const gy = m.y + this.rng.range(-10, 10);
      const nearbyGold = this.lootDrops.find(
        (d) => d.isGold && Math.hypot(d.x - gx, d.y - gy) <= 28,
      );
      if (nearbyGold) {
        nearbyGold.count += gold;
        nearbyGold.label = `${nearbyGold.count} gp`;
        nearbyGold.age = 0;
      } else {
        this.lootDrops.push({
          id: this.nextEntityId++,
          x: gx,
          y: gy,
          itemId: 'gold',
          count: gold,
          isGold: true,
          isRare: false,
          age: 0,
          colorHex: '#F0C75E',
          label: `${gold} gp`,
        });
      }
    }

    for (const entry of def.lootTable) {
      if (
        sealMods.blockRegularPotDrops &&
        (entry.itemId === 'health_potion' ||
          entry.itemId === 'strong_health_potion' ||
          entry.itemId === 'mana_potion' ||
          entry.itemId === 'strong_mana_potion')
      ) {
        continue;
      }
      const itemDef = getItemDef(entry.itemId);
      if (!itemDef) continue;
      const isRare =
        itemDef.rarity === 'rare' ||
        itemDef.rarity === 'epic' ||
        itemDef.rarity === 'legendary';
      const terrorMult = this.isTerrorized ? 1.45 + this.atlasMods.terrorExtraMult : 1.0;
      const depthUniqueMult = this.floor.floorNumber >= 5 ? 1 + (this.floor.floorNumber - 4) * 0.2 : 1.0;
      const luckMult = computePlayerStats(p).lootLuckMult;
      const chance = isRare
        ? Math.min(0.98, entry.chance * rareLootMult * terrorMult * depthUniqueMult * luckMult)
        : entry.chance;
      if (!this.rng.chance(chance)) continue;
      const count = this.rng.int(entry.minCount, entry.maxCount);

      lootSummary.push(count > 1 ? `${count}x ${itemDef.name.toLowerCase()}` : `a ${itemDef.name.toLowerCase()}`);

      const dropX = m.x + this.rng.range(-16, 16);
      const dropY = m.y + this.rng.range(-16, 16);
      const eliteBonusIlvl = m.eliteAffix ? this.atlasMods.eliteGoblinIlvlBonus : 0;
      const dropIlvl =
        computeDropItemLevel(this.floor.floorNumber, {
          isBoss: Boolean(def.isBoss),
          isElite: Boolean(m.eliteAffix),
          isTerrorized: this.isTerrorized,
        }) + eliteBonusIlvl;
      this.spawnLootDrop(dropX, dropY, itemDef.id, count, false, {
        isBoss: Boolean(def.isBoss),
        isElite: Boolean(m.eliteAffix),
        itemLevel: dropIlvl,
      });
      if (isRare) {
        this.emit({ type: 'loot_dropped', itemId: itemDef.id, isRare: true, x: dropX, y: dropY });
      }
    }

    // Milestone 7.0A + 7.0B: Elite Champion Crafting Orb drops (boosted by Atlas Orb Hoarders!)
    if (m.eliteAffix && !this.gauntletMeta) {
      if (this.rng.chance(Math.min(0.9, 0.18 * this.atlasMods.eliteOrbMult))) {
        this.orbsEarned.chaos_orb += 1;
        lootSummary.push('a Chaos Reforge Orb');
      }
      if (this.floor.floorNumber >= 3 && this.rng.chance(Math.min(0.7, 0.06 * this.atlasMods.eliteOrbMult))) {
        this.orbsEarned.exalt_orb += 1;
        lootSummary.push('an Exalted Ember Slam');
      }
    }

    // Elite Champion guaranteed Blood-for-Blood Flask Refills + Rune + Smart-Biased Class Relic/Unique roll!
    if (m.eliteAffix) {
      const hpPotId = this.floor.floorNumber >= 3 ? 'strong_health_potion' : 'health_potion';
      const mpPotId = this.floor.floorNumber >= 3 ? 'strong_mana_potion' : 'mana_potion';
      this.spawnLootDrop(m.x - 14, m.y - 10, hpPotId, 1, false);
      if (!sealMods.blockManaPotDrops) {
        this.spawnLootDrop(m.x + 14, m.y - 10, mpPotId, 1, false);
      }
      const runePool =
        this.floor.floorNumber >= 3
          ? ['rune_death', 'rune_frost_nova', 'rune_vitality']
          : ['rune_fireball', 'rune_frost_nova', 'rune_death'];
      const guaranteedRune = this.rng.pick(runePool);
      const runeDef = getItemDef(guaranteedRune);
      if (runeDef) {
        const rx = m.x + this.rng.range(-18, 18);
        const ry = m.y + this.rng.range(-18, 18);
        this.spawnLootDrop(rx, ry, runeDef.id, 2, false);
        lootSummary.push(`2x ${runeDef.name.toLowerCase()}`);
      }
      const apexBonus = this.atlasMods.apexPredator ? 1.4 : 1.0;
      if (this.rng.chance(Math.min(0.98, 0.45 * sealMods.rareLootMult * delveRareMult * apexBonus))) {
        const relicPool =
          this.floor.floorNumber >= 3
            ? [
                'runed_plate_armor',
                'vampire_shield',
                'scepter_of_storms',
                'infernal_arbalest',
                'frostspire_rod',
                'abyssal_blade',
                'whispering_boots',
                'voidsilk_archrobe',
                'valkyrie_cuirass',
                'starfall_quiver',
                'elderwood_shroud',
                'thornbound_demonplate',
                'executioners_cleaver',
                'bastion_of_the_martyr',
                'inferno_spellblade',
                'grimoire_of_blood_oaths',
                'mantle_of_chain_conduit',
                'whispering_caltrop_quiver',
                'dawnbreaker_spear',
                'inquisitors_aegis_buckler',
                'rod_of_the_blighted_grove',
                'shroud_of_the_plaguewalker',
                'chalice_of_eternal_winter',
              ]
            : [
                'fire_sword',
                'serpent_sword',
                'dragon_shield',
                'boots_of_haste',
                'time_ring',
                'stealth_ring',
                'cinderweave_mantle',
                'tome_of_embers',
                'stormcaller_vestments',
                'codex_of_the_tempest',
                'hawkeye_brigandine',
                'barbed_quiver',
                'seraphim_scale_mail',
                'sanctified_bolt_case',
                'thornbark_mantle',
                'blight_bone_totem',
                'glacierhide_coat',
                'heartwood_chalice',
              ];
        const relicId = pickSmartBiasedRelic(relicPool, p.vocationId, () => this.rng.next(), 0.65);
        const relicDef = getItemDef(relicId);
        if (relicDef) {
          const rx = m.x + this.rng.range(-20, 20);
          const ry = m.y + this.rng.range(-20, 20);
          const eliteDropIlvl =
            computeDropItemLevel(this.floor.floorNumber, {
              isElite: true,
              isTerrorized: this.isTerrorized,
            }) + this.atlasMods.eliteGoblinIlvlBonus;
          this.spawnLootDrop(rx, ry, relicDef.id, 1, false, { isElite: true, itemLevel: eliteDropIlvl });
          this.emit({ type: 'loot_dropped', itemId: relicDef.id, isRare: true, x: rx, y: ry });
          lootSummary.push(`a ${relicDef.name.toLowerCase()}`);
        }
      }
    }

    // Classic green Tibia Loot Server Log
    if (lootSummary.length > 0 && (def.tier >= 2 || lootSummary.length > 1 || def.isBoss || m.eliteAffix)) {
      const affixes = m.eliteAffixes && m.eliteAffixes.length > 0 ? m.eliteAffixes : m.eliteAffix ? [m.eliteAffix] : [];
      const affixPrefix =
        affixes.length > 0
          ? `${affixes.map((a) => (a === 'arcane_ward' ? 'arcane-warded' : a)).join(' • ')} `
          : '';
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: `Loot of ${def.isBoss ? '' : 'a '}${affixPrefix}${def.name.toLowerCase()}: ${lootSummary.join(', ')}.`,
      });
    }

    // Grant XP & check level-up (Elites award 2.4x XP!)
    this.grantXp(Math.round(def.xp * (m.eliteAffix ? 2.4 : 1.0)));

    // Resolve Fallen Hero Tombstone after XP so simultaneous Level-Up queues cleanly into Tombstone Choice!
    if (m.tombstonePropId !== undefined) {
      handleTombstoneGuardianKilled(this, m.tombstonePropId);
    }

    // Check Boss victory -> Pinnacle rewards, Abyssal Seal Keys, Boss Embers & unmistakable in-world Sanctuary Guide Portal!
    if (def.isBoss) {
      if (this.pinnacleMode === 'demon_crucible') {
        const remainingLords = this.monsters.some((other) => other.id !== m.id && other.isBoss && other.hp > 0);
        if (!remainingLords) {
          this.bossDefeated = true;
          this.pinnacleCleared = 'demon_crucible';
          this.bossEmbersEarned += 2;
          this.orbsEarned.corruption_orb += 1;
          // Roll 3 (or 4 with Atlas Pinnacle Fortune!) distinct Build-Defining Class Uniques
          const choiceCount = this.atlasMods.pinnacleFortune ? 4 : 3;
          const ownUniques = getClassUniqueIds(p.vocationId);
          const allUniques = getClassUniqueIds();
          const pool = ownUniques.length >= choiceCount ? [...ownUniques] : [...allUniques];
          const picks: string[] = [];
          for (const ownId of ownUniques) {
            if (picks.length >= choiceCount) break;
            const idx = pool.indexOf(ownId);
            if (idx >= 0) picks.push(pool.splice(idx, 1)[0]!);
          }
          while (picks.length < choiceCount && pool.length > 0) {
            const idx = this.rng.int(0, pool.length - 1);
            picks.push(pool.splice(idx, 1)[0]!);
          }
          this.pinnacleRewardChoices = picks;
          this.phase = 'pinnacle_reward';
          this.emit({
            type: 'server_log',
            tone: 'raid',
            text: `THE DEMON CRUCIBLE CONQUERED! Claim 1 of ${picks.length} Build-Defining Class Uniques + "Crucible Champion" Title!`,
          });
          this.emit({ type: 'floor_cleared', floorNumber: this.floor.floorNumber });
        }
        return;
      }

      if (this.pinnacleMode === 'cinder_labyrinth') {
        this.bossDefeated = true;
        this.pinnacleCleared = 'cinder_labyrinth';
        const labEmbers = 3 + (this.atlasMods.pinnacleFortune ? 1 : 0);
        this.bossEmbersEarned += labEmbers;
        this.orbsEarned.corruption_orb += 1;
        this.orbsEarned.exalt_orb += 1;
        const uniquePool = getClassUniqueIds();
        const uniqueId = pickSmartBiasedRelic(uniquePool, p.vocationId, () => this.rng.next(), 0.75);
        this.spawnLootDrop(m.x, m.y, uniqueId, 1, false, { isBoss: true, itemLevel: 15 });
        this.emit({ type: 'loot_dropped', itemId: uniqueId, isRare: true, x: m.x, y: m.y });
        spawnDescentShrine(this, m.x, m.y);
        this.emit({
          type: 'server_log',
          tone: 'raid',
          text: `THE CINDER LABYRINTH CONQUERED! +${labEmbers} Boss Embers, guaranteed Class Unique & "Labyrinth Conqueror" Title — enter the Sanctuary Portal!`,
        });
        this.emit({ type: 'floor_cleared', floorNumber: this.floor.floorNumber });
        return;
      }

      // Sovereign Keystone Twin Throne check: wait until BOTH Twin Raid Bosses fall!
      if (this.twinBossActive) {
        const twinStillAlive = this.monsters.some((other) => other.id !== m.id && other.isBoss && other.hp > 0);
        if (twinStillAlive) {
          this.emit({
            type: 'server_log',
            tone: 'raid',
            text: `1 of 2 Twin Raid Bosses fallen! Defeat its twin to claim 2× Keys, 2× Embers & a Guaranteed Class Unique!`,
          });
          return;
        }
      }

      // Standard / Terrorized / Endless Abyssal Depths Boss kill
      const isTwinVictory = this.twinBossActive;
      this.twinBossActive = false;
      this.bossDefeated = true;
      const baseEmbers = this.gauntletMeta ? 0 : getBossEmberDropCount(this.floor.floorNumber);
      const streakBonus =
        !this.gauntletMeta && this.delveStreak > 0 && this.floor.floorNumber >= 3 ? 1 : 0;
      const atlasEmbers = this.gauntletMeta ? 0 : this.atlasMods.extraBossEmbers;
      const embers = (baseEmbers + streakBonus + atlasEmbers) * (isTwinVictory ? 2 : 1);
      if (embers > 0) {
        this.bossEmbersEarned += embers;
      }

      // Award Abyssal Seal Keys (Guaranteed on Floor -4 & Endless -5+; Terrorized + Atlas Keymaster's Instinct!)
      let keysGained = 0;
      if (!this.gauntletMeta) {
        if (this.floor.floorNumber >= 4) {
          keysGained += 1;
        } else {
          const terrorKeyBase = this.isTerrorized ? 0.45 + this.atlasMods.terrorExtraMult : 0.12;
          const keyChance = terrorKeyBase + sealMods.keyDropBonus + this.atlasMods.earlyBossKeyBonus;
          if (this.rng.chance(Math.min(0.95, keyChance))) keysGained += 1;
        }
      }
      if (isTwinVictory) keysGained *= 2;
      if (keysGained > 0) {
        this.abyssalKeysEarned += keysGained;
      }

      // Milestone 7.0A + 7.0B: Raid Boss Crafting Orb drops (boosted by Sovereign's Tribute!)
      const orbsText: string[] = [];
      if (!this.gauntletMeta) {
        if (this.rng.chance(0.55)) {
          this.orbsEarned.chaos_orb += 1;
          orbsText.push('+1 Chaos Orb');
        }
        if (this.floor.floorNumber >= 3 && this.rng.chance(0.32)) {
          this.orbsEarned.exalt_orb += 1;
          orbsText.push('+1 Exalt Slam');
        }
        const corruptChance =
          this.floor.floorNumber >= 5 ? 0.45 : this.isTerrorized ? 0.35 : this.floor.floorNumber >= 4 ? 0.25 : 0;
        if (corruptChance > 0 && this.rng.chance(corruptChance)) {
          this.orbsEarned.corruption_orb += 1;
          orbsText.push('+1 Corruption Orb');
        }
        if (this.atlasMods.bossOrbBonusChance > 0 && this.rng.chance(this.atlasMods.bossOrbBonusChance)) {
          if (this.rng.chance(0.55)) {
            this.orbsEarned.exalt_orb += 1;
            orbsText.push('+1 Exalt (Sovereign)');
          } else {
            this.orbsEarned.corruption_orb += 1;
            orbsText.push('+1 Corruption (Sovereign)');
          }
        }
      }

      // On Endless Depth -5+, Terrorized, or Twin Throne Boss kills, bonus guaranteed smart-biased Unique/Relic roll!
      if (!this.gauntletMeta && (isTwinVictory || this.floor.floorNumber >= 5 || this.isTerrorized)) {
        const uniquePool = getClassUniqueIds();
        const bonusUniqueChance = isTwinVictory
          ? 1.0
          : this.floor.floorNumber >= 5
            ? Math.min(0.95, 0.35 + (this.floor.floorNumber - 5) * 0.15)
            : 0.32 + this.atlasMods.terrorExtraMult;
        if (this.rng.chance(bonusUniqueChance)) {
          const uid = pickSmartBiasedRelic(uniquePool, p.vocationId, () => this.rng.next(), 0.7);
          this.spawnLootDrop(m.x + 18, m.y - 12, uid, 1, false, { isBoss: true });
          this.emit({ type: 'loot_dropped', itemId: uid, isRare: true, x: m.x + 18, y: m.y - 12 });
        }
      }

      // Spawn the unmistakable glowing Sanctuary Guide Portal right in the cleared chamber!
      spawnDescentShrine(this, m.x, m.y);

      this.emit({
        type: 'server_log',
        tone: 'raid',
        text: `${isTwinVictory ? 'TWIN THRONE CONQUERED! ' : ''}${def.name} slain!${embers > 0 ? ` +${embers} Boss Ember${embers > 1 ? 's' : ''}` : ''}${
          keysGained > 0 ? ` • +${keysGained} Abyssal Seal Key${keysGained > 1 ? 's' : ''}!` : ''
        }${orbsText.length > 0 ? ` • ${orbsText.join(' ')}` : ''} Walk into the glowing Sanctuary Guide Portal to Extract, Ignite Greed Altar, or Descend!`,
      });
      this.emit({ type: 'floor_cleared', floorNumber: this.floor.floorNumber });
    }
  }

  private grantXp(amount: number): void {
    const p = this.player;
    const sealMods = computeSealModifiers(this.activeSeals);
    const xpMult = (p.activeBlessings.includes('wisdom') ? 1.25 : 1.0) * sealMods.xpMult;
    const gained = Math.round(amount * xpMult);
    p.xp += gained;
    this.expeditionXp += gained;

    let characterLeveled = false;
    let newlyUnlocked: string[] = [];
    let hpGain = 0;
    let manaGain = 0;

    if (p.xp >= p.xpToNext) {
      p.xp -= p.xpToNext;
      p.level += 1;
      p.xpToNext = computeXpToNext(p.level, p.vocationId);
      characterLeveled = true;

      // Classic Tibia Level 8 Oracle Vocation Awakening for Novice Adventurers!
      if (p.vocationId === 'adventurer' && p.level >= 8) {
        const prevMaxHp = p.maxHp;
        const prevMaxMana = p.maxMana;
        const stats = computePlayerStats(p);
        p.maxHp = stats.maxHp;
        p.maxMana = stats.maxMana;
        this.lastLevelHpGain = Math.max(0, Math.round(p.maxHp - prevMaxHp));
        this.lastLevelManaGain = Math.max(0, Math.round(p.maxMana - prevMaxMana));
        this.lastLevelUnlockedSpells = [];
        p.hp = p.maxHp;
        p.mana = p.maxMana;
        this.pendingUpgradeChoices = [];
        this.phase = 'vocation_awakening';
        this.emit({
          type: 'level_up',
          level: p.level,
          choices: [],
        });
        this.emit({
          type: 'server_log',
          tone: 'raid',
          text: 'THE ORACLE OF ASHGATE CALLS! You reached Level 8 — choose your permanent Vocation!',
        });
        return;
      }

      // Unlock milestone spells for this vocation (Promotions are strictly earned at the Temple Oracle Altar!)
      for (const spell of Object.values(SPELLS)) {
        const matchesVoc =
          spell.vocation === p.vocationId ||
          spell.vocation === 'shared' ||
          (Array.isArray(spell.vocation) && spell.vocation.includes(p.vocationId));
        if (
          matchesVoc &&
          !spell.runeItemId &&
          spell.unlockLevel <= p.level &&
          !p.unlockedSpells.includes(spell.id)
        ) {
          p.unlockedSpells.push(spell.id);
          newlyUnlocked.push(spell.id);
          this.emit({
            type: 'server_log',
            tone: 'system',
            text: `Unlocked new spell: ${spell.name}!`,
          });
        }
      }

      const prevMaxHp = p.maxHp;
      const prevMaxMana = p.maxMana;
      const stats = computePlayerStats(p);
      p.maxHp = stats.maxHp;
      p.maxMana = stats.maxMana;
      hpGain = Math.max(0, Math.round(p.maxHp - prevMaxHp));
      manaGain = Math.max(0, Math.round(p.maxMana - prevMaxMana));
      // Modest Tibia-style level-up restore (not full heal freebie!)
      p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.25));
      p.mana = Math.min(p.maxMana, p.mana + Math.round(p.maxMana * 0.25));
      this.emit({
        type: 'server_log',
        tone: 'system',
        text: `You advanced from Level ${p.level - 1} to Level ${p.level}.`,
      });
    }

    // Decoupled Per-Run Expedition Rank — guarantees fast Arcana & Golden Keystones (Ranks 2, 4, 6) at ANY character level!
    let rankLeveled = false;
    if (this.expeditionXp >= this.expeditionXpToNext) {
      this.expeditionXp -= this.expeditionXpToNext;
      this.expeditionRank += 1;
      const floorXpScale = 1 + (this.floor.floorNumber - 1) * 0.95;
      this.expeditionXpToNext = Math.round(95 * floorXpScale * Math.pow(1.28, this.expeditionRank - 1));
      rankLeveled = true;
      if (!characterLeveled) {
        // Modest rank-up surge restore
        p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.12));
        p.mana = Math.min(p.maxMana, p.mana + Math.round(p.maxMana * 0.15));
      }
      this.emit({
        type: 'server_log',
        tone: 'system',
        text: `Expedition Rank ${this.expeditionRank} reached! Choose an Arcana blessing.`,
      });
    }

    if (rankLeveled || characterLeveled) {
      this.lastLevelHpGain = hpGain;
      this.lastLevelManaGain = manaGain;
      this.lastLevelUnlockedSpells = newlyUnlocked;
      this.pendingUpgradeChoices = this.rollUpgradeChoices(this.expeditionRank);
      this.phase = 'level_up';
      this.emit({
        type: 'level_up',
        level: p.level,
        choices: this.pendingUpgradeChoices,
      });
    }
  }

  private rollUpgradeChoices(rank = this.expeditionRank, excludeIds?: Set<string>): UpgradeDef[] {
    const p = this.player;
    const eligibleAll = UPGRADES.filter((u) => {
      const matchesVoc =
        u.vocation === p.vocationId ||
        u.vocation === 'shared' ||
        (Array.isArray(u.vocation) && u.vocation.includes(p.vocationId));
      return matchesVoc && (p.upgradeStacks[u.id] ?? 0) < u.maxStacks;
    });

    const filtered =
      excludeIds && eligibleAll.filter((u) => !excludeIds.has(u.id)).length >= 3
        ? eligibleAll.filter((u) => !excludeIds.has(u.id))
        : eligibleAll;

    const keystones = filtered.filter((u) => u.isKeystone);
    const standard = filtered.filter((u) => !u.isKeystone);
    // Guarantee gleaming Golden Keystones at Expedition Ranks 2, 4, 6, 9, 12... (plus legacy Lv.3/6/10)
    const isMilestoneRank =
      rank === 2 ||
      rank === 4 ||
      rank === 6 ||
      (rank >= 9 && (rank - 9) % 3 === 0) ||
      p.level === 3 ||
      p.level === 6 ||
      p.level === 10;

    const picks: UpgradeDef[] = [];
    if (keystones.length > 0 && (isMilestoneRank || this.rng.chance(0.2))) {
      const kIdx = Math.floor(this.rng.next() * keystones.length);
      picks.push(keystones.splice(kIdx, 1)[0]!);
    }

    const remainingPool = [...standard, ...keystones];
    while (picks.length < 3 && remainingPool.length > 0) {
      const idx = Math.floor(this.rng.next() * remainingPool.length);
      picks.push(remainingPool.splice(idx, 1)[0]!);
    }
    return picks;
  }

  applyUpgradeChoice(upgradeId: string): void {
    if (this.phase !== 'level_up') return;
    const p = this.player;
    p.upgradeStacks[upgradeId] = (p.upgradeStacks[upgradeId] ?? 0) + 1;

    if (upgradeId === 'vitality_boost') {
      const stats = computePlayerStats(p);
      p.maxHp = stats.maxHp;
      p.hp = Math.min(p.maxHp, p.hp + 35);
    }

    this.pendingUpgradeChoices = [];
    this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
  }

  /**
   * Resolves a cleared Fallen Hero Tombstone:
   * - 'plunder': Burst out the fallen hero's Relic + Gold on the floor.
   * - 'consecrate': Restore 50% HP & MP, grant generous XP, earn +1 Consecration Karma,
   *   and record remote tribute if the grave belonged to another live hero!
   */
  resolveTombstoneChoice(choice: 'plunder' | 'consecrate'): void {
    if (this.phase !== 'tombstone_choice' || this.pendingTombstonePropId === null) return;
    const tomb = this.props.find(
      (pr) => pr.id === this.pendingTombstonePropId && pr.kind === 'tombstone',
    );
    this.pendingTombstonePropId = null;

    if (!tomb || !tomb.grave) {
      this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
      return;
    }

    const grave = tomb.grave;
    tomb.state = 'used';
    const sealMods = computeSealModifiers(this.activeSeals);

    if (choice === 'plunder') {
      const goldAmt = Math.round(grave.goldValue * sealMods.goldMult);
      this.spawnLootDrop(tomb.x - 16, tomb.y + 8, 'gold', goldAmt, true);
      const relicDef = getItemDef(grave.droppedItemId);
      if (relicDef) {
        this.spawnLootDrop(tomb.x + 14, tomb.y - 8, relicDef.id, 1, false);
        this.emit({ type: 'loot_dropped', itemId: relicDef.id, isRare: true, x: tomb.x + 14, y: tomb.y - 8 });
      }
      this.emit({
        type: 'tombstone_resolved',
        choice: 'plunder',
        heroName: grave.heroName,
        x: tomb.x,
        y: tomb.y,
      });
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: `Plundered ${grave.heroName}'s grave — claimed ${relicDef?.name ?? 'Relic'} and ${goldAmt} gp!`,
      });
      this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
      return;
    }

    // Consecrate the Grave!
    tomb.consecrated = true;
    this.consecratedThisRun += 1;
    if (grave.isRemotePlayer) {
      this.consecratedRemoteGraves.push(grave);
    }
    const healHp = Math.round(this.player.maxHp * 0.5);
    const healMp = Math.round(this.player.maxMana * 0.5);
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + healHp);
    this.player.mana = Math.min(this.player.maxMana, this.player.mana + healMp);
    this.emit({ type: 'heal', target: 'player', x: this.player.x, y: this.player.y, amount: healHp });
    this.emit({ type: 'potion_used', kind: 'mp', x: this.player.x, y: this.player.y, amount: healMp });
    this.emit({
      type: 'tombstone_resolved',
      choice: 'consecrate',
      heroName: grave.heroName,
      x: tomb.x,
      y: tomb.y,
    });
    const xpReward = 120 + this.floor.floorNumber * 85;
    this.emit({
      type: 'server_log',
      tone: 'system',
      text: `Consecrated ${grave.heroName}'s grave! +1 Karma, +${healHp} HP, +${healMp} MP & +${xpReward} XP!${
        grave.isRemotePlayer ? ` (${Math.round(grave.goldValue * 0.5)} gp tribute sent to Ashgate Temple!)` : ''
      }`,
    });
    this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
    this.grantXp(xpReward);
  }

  /**
   * Classic Tibia Level 8 Oracle Vocation Awakening:
   * Permanently transforms an Adventurer into Knight, Sorcerer, Paladin, or Druid,
   * upgrading Rookgaard starter gear, unlocking vocation spells up to current level,
   * and restoring full HP & Mana!
   */
  chooseVocation(chosen: ChosenVocationId): void {
    const p = this.player;
    if (p.vocationId !== 'adventurer') return;

    const voc = getVocationDef(chosen);
    p.vocationId = chosen;
    p.xpToNext = computeXpToNext(p.level, chosen);

    // Replace Rookgaard starter items AND strip any incompatible pre-Lv.8 gear safely into backpack!
    if (!p.equipment.weapon || p.equipment.weapon === 'short_sword') {
      p.equipment.weapon = voc.startingWeaponId;
    }
    if (!p.equipment.armor || p.equipment.armor === 'leather_tunic') {
      p.equipment.armor = voc.startingArmorId;
    }
    if (voc.startingShieldId) {
      if (!p.equipment.shield || p.equipment.shield === 'wooden_buckler') {
        p.equipment.shield = voc.startingShieldId;
      }
    } else if (p.equipment.shield === 'wooden_buckler') {
      delete p.equipment.shield;
    }
    const slotOrder: EquipmentSlot[] = ['weapon', 'armor', 'shield', 'boots', 'ring', 'amulet'];
    for (const slot of slotOrder) {
      const id = p.equipment[slot];
      if (!id) continue;
      if (!canVocationEquip(chosen, id, p.equipment).ok) {
        addBackpackItem(this, id, 1);
        delete p.equipment[slot];
      }
    }
    if (!p.equipment.weapon) p.equipment.weapon = voc.startingWeaponId;
    if (!p.equipment.armor) p.equipment.armor = voc.startingArmorId;
    if (!p.equipment.shield && voc.startingShieldId) p.equipment.shield = voc.startingShieldId;

    // Ensure newly awakened Lv.8 heroes reach fair Lv.8 skill parity (eliminates -10 skill deficit!)
    const lvlBonus = Math.max(0, p.level - 1);
    p.meleeSkill = Math.max(p.meleeSkill, voc.baseMeleeSkill + lvlBonus * 1.2);
    p.distanceSkill = Math.max(p.distanceSkill, voc.baseDistanceSkill + lvlBonus * 1.2);
    p.shieldingSkill = Math.max(p.shieldingSkill, voc.baseShieldingSkill + lvlBonus * 1.0);
    p.magicLevel = Math.max(p.magicLevel, voc.baseMagicLevel + lvlBonus * 1.1);

    // Unlock all vocation + shared spells up to current level (replace Adventurer novice spells)
    const nextSpells = [...voc.startingSpells];
    for (const spell of Object.values(SPELLS)) {
      const matchesVoc =
        spell.vocation === chosen ||
        spell.vocation === 'shared' ||
        (Array.isArray(spell.vocation) && spell.vocation.includes(chosen));
      if (
        matchesVoc &&
        !spell.runeItemId &&
        spell.unlockLevel <= p.level &&
        !nextSpells.includes(spell.id)
      ) {
        nextSpells.push(spell.id);
      }
    }
    p.unlockedSpells = nextSpells;

    const stats = computePlayerStats(p);
    p.maxHp = stats.maxHp;
    p.maxMana = stats.maxMana;
    p.hp = p.maxHp;
    p.mana = p.maxMana;

    this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
    this.emit({
      type: 'level_up',
      level: p.level,
      choices: [],
    });
    this.emit({
      type: 'server_log',
      tone: 'raid',
      text: `VOCATION AWAKENED! The Oracle crowns you a ${voc.name}. Your new spells & kit are ready!`,
    });
  }

  private updateCorpsesAndLoot(dt: number): void {
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const c = this.corpses[i]!;
      c.age += dt;
      if (c.age >= c.maxAge) this.corpses.splice(i, 1);
    }

    const p = this.player;
    for (let i = this.lootDrops.length - 1; i >= 0; i--) {
      const drop = this.lootDrops[i]!;
      drop.age += dt;
      if (drop.age > 75 && !drop.isRare) {
        this.lootDrops.splice(i, 1);
        continue;
      }

      // Tight-proximity looting with snappy short-range magnetic pull-in (56px swoop -> collect!)
      const pickupDist = drop.isGold ? 36 : 30;
      const magnetDist = drop.isGold ? 64 : 52;
      const dx = p.x - drop.x;
      const dy = p.y - drop.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= magnetDist * magnetDist && distSq > pickupDist * pickupDist && drop.age > 0.22) {
        const dist = Math.sqrt(distSq);
        const pull = 240 * dt;
        drop.x += (dx / dist) * pull;
        drop.y += (dy / dist) * pull;
      }
      if (distSq <= pickupDist * pickupDist) {
        if (drop.isRare) {
          this.runDiscoveredRelics.add(drop.itemId);
        }
        this.collectLootDrop(drop);
        this.lootDrops.splice(i, 1);
      }
    }
  }

  private collectLootDrop(drop: LootDropEntity): void {
    const p = this.player;
    if (drop.isGold) {
      const gf = computePlayerStats(p).goldFindMult;
      p.gold += Math.max(1, Math.round(drop.count * gf));
    } else {
      const def = getItemDef(drop.itemId);
      if (def?.category === 'food' && def.consumable?.foodDuration) {
        p.foodTimer = Math.min(180, p.foodTimer + def.consumable.foodDuration * drop.count);
      } else if (
        def?.category === 'equipment' &&
        def.slot &&
        !p.equipment[def.slot] &&
        canVocationEquip(p.vocationId, def.id, p.equipment).ok
      ) {
        // Auto-equip into empty slot cleanly ONLY if strictly valid for this vocation!
        p.equipment[def.slot] = def.id;
        if (drop.gearInstance) {
          p.equippedInstances = p.equippedInstances ?? {};
          p.equippedInstances[def.slot] = drop.gearInstance;
        }
      } else {
        addBackpackItem(this, drop.itemId, drop.count);
        if (def?.category === 'equipment' && drop.gearInstance) {
          p.gearBackpack = p.gearBackpack ?? [];
          p.gearBackpack.push(drop.gearInstance);
        }
      }
    }

    this.emit({
      type: 'loot_collected',
      itemId: drop.itemId,
      label: drop.label,
      count: drop.count,
      isRare: drop.isRare,
      x: drop.x,
      y: drop.y,
    });
  }

  private updateWaveDirector(dt: number): void {
    const waves = this.floor.waves;
    let activeIdx = waves.length - 1;
    for (let i = 0; i < waves.length; i++) {
      const w = waves[i]!;
      if (this.floorTime >= w.startTime && this.floorTime < w.endTime) {
        activeIdx = i;
        break;
      }
    }

    const wave = waves[activeIdx]!;
    if (activeIdx !== this.lastWavePhaseIdx) {
      this.lastWavePhaseIdx = activeIdx;
      if (wave.announcement) {
        this.emit({ type: 'server_log', tone: 'system', text: wave.announcement });
      }
    }

    // Tick active in-room Summon Rifts (0.85s telegraph -> enemy emerges!)
    for (let i = this.summonRifts.length - 1; i >= 0; i--) {
      const rift = this.summonRifts[i]!;
      rift.remaining -= dt;
      if (rift.remaining <= 0) {
        if (!this.bossDefeated && this.monsters.length < 65) {
          this.spawnMonster(rift.monsterId, rift.x, rift.y);
        }
        this.summonRifts.splice(i, 1);
      }
    }

    // Demon Crucible 6x6 Killbox has no regular wave spawns — pure 4-Lord fight!
    if (this.pinnacleMode === 'demon_crucible') return;

    // Spawn Blood Bell after 90s OR 35 floor kills (skipped in Cinder Labyrinth where 4 Blood Seals summon Uber Overlord!)
    if (
      !this.pinnacleMode &&
      !this.bossSpawned &&
      !this.bossBellSpawned &&
      (this.floorTime >= 90 || (this.player.killsThisFloor ?? 0) >= 35)
    ) {
      this.bossBellSpawned = true;
      spawnBossBell(this);
    }

    // Spawn Cracked Waygate at 90s on normal runs (5s/9s noisy early extraction valve!)
    if (!this.gauntletMeta && !this.pinnacleMode && !this.bossDefeated && !this.waygateSpawned && this.floorTime >= 90) {
      this.waygateSpawned = true;
      spawnCrackedWaygate(this);
    }

    // Seal of Backspawn & Cinder Labyrinth: ambush a flanking Punisher pack behind player's movement vector!
    const sealModsBack = computeSealModifiers(this.activeSeals);
    const backspawnPeriod =
      this.pinnacleMode === 'cinder_labyrinth' ? 20 : sealModsBack.backspawnInterval;
    if (!this.bossDefeated && backspawnPeriod > 0) {
      this.backspawnTimer -= dt;
      if (this.backspawnTimer <= 0 && this.monsters.length < 52) {
        this.backspawnTimer = backspawnPeriod;
        const moveAng =
          Math.hypot(this.player.vx, this.player.vy) > 10
            ? Math.atan2(this.player.vy, this.player.vx)
            : this.player.aimAngle;
        const behindAng = moveAng + Math.PI;
        for (let k = 0; k < 2; k++) {
          const ang = behindAng + (k === 0 ? -0.35 : 0.35);
          const pt = this.map.snapToOpenPosition(
            this.player.x + Math.cos(ang) * 165,
            this.player.y + Math.sin(ang) * 165,
            18,
          );
          const mId = this.rollWeightedMonster(wave.weights);
          const spawned = this.spawnMonster(mId, pt.x, pt.y);
          spawned.packRole = 'punisher';
          spawned.flankAngleOffset = k === 0 ? 0.52 : -0.52;
        }
        this.emit({
          type: 'server_log',
          tone: 'danger',
          text: 'BACKSPAWN AMBUSH! Flanking Punishers emerge right behind your corridor!',
        });
      }
    }

    // Spawn Raid Boss at floor climax
    if (!this.bossSpawned && this.floorTime >= this.floor.bossSpawnTime) {
      this.summonBossEarly();
    }

    // Stop regular wave spawns once the floor boss is defeated so player can grab loot & enter Shrine
    if (this.bossDefeated) return;

    // Surge-and-Breather Wave Beats (3 escalating surges at 35s, 85s, 135s -> 0.85s rifts + 4.5s breather!)
    const surgeTimes = [35, 85, 135];
    if (this.surgesTriggered < surgeTimes.length && this.floorTime >= surgeTimes[this.surgesTriggered]!) {
      const waveIdx = this.surgesTriggered + 1;
      this.surgesTriggered += 1;
      const packSize = 3 + Math.min(3, waveIdx);
      const center = this.player;
      for (let k = 0; k < packSize; k++) {
        const ang = (k * Math.PI * 2) / packSize + this.rng.range(-0.35, 0.35);
        const dist = this.rng.range(155, 225);
        const pt = this.map.snapToOpenPosition(
          center.x + Math.cos(ang) * dist,
          center.y + Math.sin(ang) * dist,
          16,
        );
        const monsterId = this.rollWeightedMonster(wave.weights);
        this.summonRifts.push({
          id: this.nextEntityId++,
          x: pt.x,
          y: pt.y,
          monsterId,
          remaining: 0.85,
          duration: 0.85,
        });
      }
      // Tight 1.0s post-surge rhythm (eliminates 4.5s dead air!)
      this.waveSpawnTimer = Math.max(this.waveSpawnTimer, 1.0);
      const surgeLabel = `WAVE SURGE ${waveIdx}!`;
      this.emit({ type: 'wave_surge', waveIndex: waveIdx, label: surgeLabel, x: center.x, y: center.y });
      this.emit({
        type: 'server_log',
        tone: 'danger',
        text: `${surgeLabel} Summoning rifts tear open across the chamber!`,
      });
    }

    // Floor -3 Caldera Biome Hazard: periodic telegraphed Basalt Magma Vents (hits hero AND non-fire monsters!)
    if (this.floor.floorNumber === 3) {
      this.magmaVentTimer -= dt;
      if (this.magmaVentTimer <= 0) {
        this.magmaVentTimer = 10.5;
        for (let v = 0; v < 2; v++) {
          const ang = this.rng.range(0, Math.PI * 2);
          const dist = v === 0 ? this.rng.range(55, 125) : this.rng.range(120, 210);
          const pt = this.map.snapToOpenPosition(
            this.player.x + Math.cos(ang) * dist,
            this.player.y + Math.sin(ang) * dist,
            24,
          );
          this.delayedHazards.push({
            id: this.nextEntityId++,
            x: pt.x,
            y: pt.y,
            radius: 56,
            shape: 'circle',
            remaining: 1.3,
            duration: 1.3,
            damage: 58,
            element: 'fire',
            label: 'Basalt Magma Vent',
            hitsMonsters: true,
          });
        }
      }
    }

    // Periodic Elite Affix Champion spawns (boosted by Blood Moon Seal & Atlas Pack Bloodlust!)
    const sealMods = computeSealModifiers(this.activeSeals);
    this.eliteSpawnTimer -= dt;
    if (this.eliteSpawnTimer <= 0 && this.monsters.length < wave.maxAlive + 4) {
      this.eliteSpawnTimer =
        (this.floor.floorNumber >= 3 ? 28 : 34) / (sealMods.eliteRateMult * this.atlasMods.eliteRateMult);
      const eliteCandidates = wave.weights.filter((w) => getMonsterDef(w.monsterId).tier >= 2);
      const chosenId =
        eliteCandidates.length > 0
          ? this.rollWeightedMonster(eliteCandidates)
          : this.rollWeightedMonster(wave.weights);
      const affixes: EliteAffix[] =
        this.floor.floorNumber >= 4
          ? ['vampiric', 'molten', 'hasted', 'arcane_ward', 'teleporter', 'shielding']
          : ['vampiric', 'molten', 'hasted', 'arcane_ward'];
      const affix = this.rng.pick(affixes);
      const anchor = this.pickFarSpawnAnchor();
      this.spawnEliteMonster(chosenId, anchor.x, anchor.y, affix);
    }

    // Covetous Treasure Goblin rare encounter roll (once per floor; 2x chance with Atlas Gilded Trails!)
    if (!this.goblinSpawnedThisFloor && !this.gauntletMeta && !this.pinnacleMode && !this.bossDefeated) {
      this.goblinCheckTimer -= dt;
      if (this.goblinCheckTimer <= 0) {
        this.goblinCheckTimer = 28;
        const goblinChance = Math.min(0.85, 0.24 * this.atlasMods.goblinSpawnMult);
        if (this.rng.chance(goblinChance)) {
          this.spawnTreasureGoblin();
        }
      }
    }

    this.waveSpawnTimer -= dt;
    if (this.waveSpawnTimer <= 0 && this.monsters.length < wave.maxAlive) {
      this.waveSpawnTimer = wave.spawnInterval;
      const anchor = this.pickFarSpawnAnchor();
      // Coordinated Monster Synergy Packs (40% of spawns drop a tactical Anchor/Support + Flanking Punisher duo!)
      if (this.rng.chance(0.4) && this.monsters.length + 2 <= wave.maxAlive) {
        const primaryId = this.rollWeightedMonster(wave.weights);
        const primary = this.spawnMonster(
          primaryId,
          anchor.x + this.rng.range(-20, 20),
          anchor.y + this.rng.range(-20, 20),
        );
        primary.packRole =
          primaryId === 'necromancer' || primaryId === 'dread_eye' || primaryId === 'banshee'
            ? 'support'
            : 'anchor';

        const flankId = this.rollWeightedMonster(wave.weights);
        const flanker = this.spawnMonster(
          flankId,
          anchor.x + this.rng.range(-36, 36),
          anchor.y + this.rng.range(-36, 36),
        );
        flanker.packRole = 'punisher';
        flanker.flankAngleOffset = this.rng.chance(0.5) ? 0.56 : -0.56;
      } else {
        const monsterId = this.rollWeightedMonster(wave.weights);
        const spawned = this.spawnMonster(
          monsterId,
          anchor.x + this.rng.range(-24, 24),
          anchor.y + this.rng.range(-24, 24),
        );
        if (monsterId === 'necromancer' || monsterId === 'dread_eye' || monsterId === 'banshee') {
          spawned.packRole = 'support';
        } else if (
          monsterId === 'vampire' ||
          monsterId === 'hellhound' ||
          monsterId === 'giant_spider' ||
          monsterId === 'venom_wyvern'
        ) {
          spawned.packRole = 'punisher';
          spawned.flankAngleOffset = this.rng.chance(0.5) ? 0.48 : -0.48;
        }
      }
    }
  }

  /** Veteran Threat Floor + Rotating Terrorized Biome + Endless Depth (-5+) Scaling */
  getVeteranHpScale(): number {
    const depthMult = this.floor.floorNumber <= 4 ? 1.0 : 1 + (this.floor.floorNumber - 4) * 0.28;
    const parLevel =
      this.floor.floorNumber === 1 ? 6 : this.floor.floorNumber === 2 ? 10 : this.floor.floorNumber === 3 ? 13 : 16;
    const overLevels = Math.max(0, this.player.level - parLevel);
    const terrorMult = this.isTerrorized ? 1.28 : 1.0;
    return depthMult * terrorMult * (1 + overLevels * 0.06);
  }

  getVeteranDamageScale(): number {
    const depthMult = this.floor.floorNumber <= 4 ? 1.0 : 1 + (this.floor.floorNumber - 4) * 0.18;
    const parLevel =
      this.floor.floorNumber === 1 ? 6 : this.floor.floorNumber === 2 ? 10 : this.floor.floorNumber === 3 ? 13 : 16;
    const overLevels = Math.max(0, this.player.level - parLevel);
    const terrorMult = this.isTerrorized ? 1.2 : 1.0;
    return depthMult * terrorMult * (1 + overLevels * 0.05);
  }

  /** Called by Cinder Labyrinth Blood Seals; lighting all 4 unleashes the Uber Overlord! */
  handleLabyrinthSealLit(): void {
    this.labyrinthSealsLit += 1;
    const remaining = Math.max(0, 4 - this.labyrinthSealsLit);
    if (remaining > 0) {
      this.emit({
        type: 'server_log',
        tone: 'raid',
        text: `BLOOD SEAL ${this.labyrinthSealsLit}/4 IGNITED! ${remaining} seal${remaining > 1 ? 's' : ''} remaining to awaken the Uber Overlord!`,
      });
      // Immediately ambush with an Elite Champion!
      const pt = this.pickFarSpawnAnchor();
      this.spawnEliteMonster('hellhound', pt.x, pt.y, 'hasted');
    } else if (!this.bossSpawned) {
      this.bossSpawned = true;
      const center = this.map.getCenterPx();
      const uber = this.spawnMonster('abyssal_overlord', center.x, center.y);
      uber.maxHp = Math.round(uber.maxHp * 1.65);
      uber.hp = uber.maxHp;
      this.emit({
        type: 'boss_spawned',
        monsterId: 'abyssal_overlord',
        name: 'UBER ABYSSAL OVERLORD',
        announcement: 'ALL 4 BLOOD SEALS IGNITED — THE UBER ABYSSAL OVERLORD AWAKENS!',
      });
    }
  }

  /** Double-or-Nothing Ultimatum Extraction Greed Altar (35s shrinking crimson ring!) */
  igniteGreedAltar(): boolean {
    if (!this.bossDefeated || this.greedAltar.active || this.greedAltar.completed || this.gauntletMeta || this.pinnacleMode) {
      return false;
    }
    const center = this.map.getCenterPx();
    this.player.x = center.x;
    this.player.y = center.y;
    this.greedAltar = {
      active: true,
      completed: false,
      centerX: center.x,
      centerY: center.y,
      radius: 260,
      maxRadius: 260,
      remaining: 35,
      duration: 35,
      waveTimer: 7.5,
      burnTickTimer: 0.5,
    };
    this.phase = 'playing';
    // Immediate Double-Elite ambush inside the crimson blood-ring!
    const elitePool =
      this.floor.floorNumber >= 4
        ? ['hellhound', 'shadow_warlock']
        : this.floor.floorNumber === 3
          ? ['magma_elemental', 'venom_wyvern']
          : this.floor.floorNumber === 2
            ? ['vampire', 'banshee']
            : ['dragon', 'giant_spider'];
    const affixes: EliteAffix[] = ['hasted', 'vampiric', 'molten', 'arcane_ward'];
    for (let i = 0; i < 2; i++) {
      const a = (i * Math.PI) + this.rng.range(-0.4, 0.4);
      const pt = this.map.snapToOpenPosition(center.x + Math.cos(a) * 165, center.y + Math.sin(a) * 165, 22);
      this.spawnEliteMonster(elitePool[i % elitePool.length]!, pt.x, pt.y, this.rng.pick(affixes));
    }
    this.emit({
      type: 'server_log',
      tone: 'danger',
      text: 'GREED ALTAR IGNITED (DOUBLE OR NOTHING)! Survive 35s inside the shrinking blood-ring for a Guaranteed Class Unique + Boss Key + 2× Gold!',
    });
    return true;
  }

  private updateGreedAltar(dt: number): void {
    const ga = this.greedAltar;
    if (!ga.active || this.phase !== 'playing') return;
    ga.remaining = Math.max(0, ga.remaining - dt);
    const shrinkRate = this.atlasMods.lordOfAvarice ? 1.15 : 1.0;
    const elapsedFrac = Math.min(1, ((ga.duration - ga.remaining) / Math.max(1, ga.duration)) * shrinkRate);
    const minRad = this.atlasMods.lordOfAvarice ? 140 : 155;
    ga.radius = Math.round(ga.maxRadius - (ga.maxRadius - minRad) * elapsedFrac);

    // Punish stepping outside the crimson Ultimatum circle!
    const dist = Math.hypot(this.player.x - ga.centerX, this.player.y - ga.centerY);
    if (dist > ga.radius) {
      ga.burnTickTimer -= dt;
      if (ga.burnTickTimer <= 0) {
        ga.burnTickTimer = 0.5;
        applyDamageToPlayer(this, 24, 'fire', false, 'Greed Ring Boundary', undefined, true);
      }
    }

    // Periodic Greed reinforcements every 8s
    ga.waveTimer -= dt;
    if (ga.waveTimer <= 0 && ga.remaining > 4 && this.monsters.length < 18) {
      ga.waveTimer = 8.0;
      const pool = this.floor.waves[Math.max(0, this.floor.waves.length - 2)]?.weights ?? [];
      for (let i = 0; i < 3; i++) {
        const a = this.rng.range(0, Math.PI * 2);
        const pt = this.map.snapToOpenPosition(
          ga.centerX + Math.cos(a) * Math.min(ga.radius - 16, 170),
          ga.centerY + Math.sin(a) * Math.min(ga.radius - 16, 170),
          18,
        );
        const mId = pool.length > 0 ? this.rollWeightedMonster(pool) : 'hellhound';
        const m = this.spawnMonster(mId, pt.x, pt.y);
        m.packRole = 'punisher';
        m.flankAngleOffset = i % 2 === 0 ? 0.45 : -0.45;
      }
    }

    // VICTORY! Survive all 35 seconds -> Double (or 2.5x Lord of Avarice!) Gold + Guaranteed Class Unique + Keys!
    if (ga.remaining <= 0) {
      ga.active = false;
      ga.completed = true;
      this.monsters = [];
      this.projectiles = [];
      const bonusGold = this.atlasMods.lordOfAvarice
        ? Math.max(375, Math.round(this.player.gold * 1.5))
        : Math.max(250, this.player.gold);
      this.player.gold += bonusGold;
      const keysAwarded = 1 + this.atlasMods.greedExtraKeys;
      this.abyssalKeysEarned += keysAwarded;
      this.orbsEarned.chaos_orb += 1;
      const gotCorrupt = this.atlasMods.lordOfAvarice || this.rng.chance(0.5);
      if (gotCorrupt) this.orbsEarned.corruption_orb += 1;
      const uniquePool = getClassUniqueIds();
      const uniqueId = pickSmartBiasedRelic(uniquePool, this.player.vocationId, () => this.rng.next(), 0.7);
      addBackpackItem(this, uniqueId, 1);
      this.player.gearBackpack = this.player.gearBackpack ?? [];
      this.player.gearBackpack.push(
        rollGearInstance(
          uniqueId,
          computeDropItemLevel(this.floor.floorNumber, { isBoss: true, isTerrorized: this.isTerrorized }) + 2,
          () => this.rng.next(),
        ),
      );
      this.runDiscoveredRelics.add(uniqueId);
      const uDef = getItemDef(uniqueId);
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: `GREED ALTAR CONQUERED! +${bonusGold} Bonus Gold, +${keysAwarded} Abyssal Key${
          keysAwarded > 1 ? 's' : ''
        }, +1 Chaos Orb${gotCorrupt ? ', +1 Corruption Orb' : ''} & Guaranteed Unique: ${uDef?.name ?? uniqueId}!`,
      });
      this.openShrine();
    }
  }

  /** Spawns a Covetous Treasure Goblin (Milestone 7.0B) that flees & drops a Loot Piñata on kill! */
  spawnTreasureGoblin(x?: number, y?: number): MonsterEntity {
    this.goblinSpawnedThisFloor = true;
    const pos =
      x !== undefined && y !== undefined
        ? this.map.snapToOpenPosition(x, y, 16)
        : this.pickFarSpawnAnchor();
    const entity = this.spawnMonster('treasure_goblin', pos.x, pos.y);
    entity.isTreasureGoblin = true;
    entity.goblinAlerted = false;
    entity.goblinEscapeTimer = 14.0;
    entity.goblinTrailTimer = 1.0;
    this.emit({
      type: 'server_log',
      tone: 'loot',
      text: 'A COVETOUS TREASURE GOBLIN cackles nearby! Track the golden coin glint before it escapes!',
    });
    return entity;
  }

  /** Ignites an optional Abyssal Breach Tear into a 20s (24s w/ Lingering Rifts) expanding void swarm! */
  igniteBreachTear(prop: DungeonPropEntity): boolean {
    if (prop.state !== 'intact' || this.breachEvent.active || this.greedAltar.active) return false;
    prop.state = 'used';
    const dur = 20 + this.atlasMods.breachDurationBonus;
    this.breachEvent = {
      active: true,
      completed: false,
      centerX: prop.x,
      centerY: prop.y,
      radius: 120,
      maxRadius: 260,
      remaining: dur,
      duration: dur,
      kills: 0,
      tier: 1,
      spawnTimer: 1.4,
    };
    this.emit({
      type: 'prop_activated',
      kind: 'breach_tear',
      x: prop.x,
      y: prop.y,
      label: 'ABYSSAL BREACH OPENED!',
    });
    this.emit({
      type: 'server_log',
      tone: 'raid',
      text: `ABYSSAL BREACH TORN OPEN (${dur}s)! Slay Breach hordes inside the expanding void ring to escalate the Breach Coffer to Tier IV!`,
    });
    this.spawnBreachWave(4, false);
    return true;
  }

  private spawnBreachWave(count: number, includeElite: boolean): void {
    const be = this.breachEvent;
    const waveWeights =
      this.floor.waves[Math.min(this.floor.waves.length - 1, Math.max(0, this.lastWavePhaseIdx))]?.weights ??
      this.floor.waves[0]?.weights ??
      [];
    for (let i = 0; i < count; i++) {
      if (this.monsters.length >= 60) break;
      const ang = this.rng.range(0, Math.PI * 2);
      const dist = this.rng.range(Math.max(70, be.radius * 0.55), Math.max(95, be.radius - 14));
      const pt = this.map.snapToOpenPosition(be.centerX + Math.cos(ang) * dist, be.centerY + Math.sin(ang) * dist, 18);
      const mId = waveWeights.length > 0 ? this.rollWeightedMonster(waveWeights) : 'skeleton';
      if (includeElite && i === 0) {
        const affixes: EliteAffix[] = ['hasted', 'vampiric', 'molten', 'teleporter', 'shielding'];
        const el = this.spawnEliteMonster(mId, pt.x, pt.y, this.rng.pick(affixes), undefined, true);
        el.isBreachMob = true;
      } else {
        const m = this.spawnMonster(mId, pt.x, pt.y);
        m.isBreachMob = true;
        m.packRole = 'punisher';
        m.flankAngleOffset = i % 2 === 0 ? 0.42 : -0.42;
      }
    }
  }

  private updateBreachEvent(dt: number): void {
    const be = this.breachEvent;
    if (!be.active || this.phase !== 'playing') return;

    be.remaining = Math.max(0, be.remaining - dt);
    const progress = 1 - be.remaining / Math.max(1, be.duration);
    be.radius = Math.round(120 + (be.maxRadius - 120) * progress);

    be.spawnTimer -= dt;
    if (be.spawnTimer <= 0 && be.remaining > 2.0) {
      be.spawnTimer = 2.6;
      const shouldSpawnElite = be.kills >= 6 && this.rng.chance(0.45);
      this.spawnBreachWave(3, shouldSpawnElite);
    }

    if (be.remaining <= 0) {
      be.active = false;
      be.completed = true;
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        if (this.monsters[i]!.isBreachMob) {
          if (this.player.lockedTargetId === this.monsters[i]!.id) this.player.lockedTargetId = null;
          this.monsters.splice(i, 1);
        }
      }
      const lootMult = this.atlasMods.breachLootMult;
      const tier = be.tier;
      const goldBurst = Math.round((85 + tier * 75) * lootMult * (1 + (this.floor.floorNumber - 1) * 0.2));
      this.spawnLootDrop(be.centerX, be.centerY, 'gold', goldBurst, true);

      const summary: string[] = [`${goldBurst} gp`];
      if (!this.gauntletMeta) {
        if (tier >= 3 || (tier === 2 && this.rng.chance(Math.min(1, 0.6 * lootMult)))) {
          this.orbsEarned.chaos_orb += 1;
          summary.push('+1 Chaos Orb');
        }
        if (tier >= 4 || (tier === 3 && this.rng.chance(Math.min(1, 0.45 * lootMult)))) {
          this.orbsEarned.exalt_orb += 1;
          summary.push('+1 Exalt Slam');
        }
        if (tier >= 4) {
          this.bossEmbersEarned += 1;
          summary.push('+1 Boss Ember');
          if (this.rng.chance(0.5)) {
            this.orbsEarned.corruption_orb += 1;
            summary.push('+1 Corruption Orb');
          }
        }
      }

      const dropCount = tier >= 4 ? 2 : tier >= 2 ? 1 : 0;
      const relicPool =
        tier >= 4
          ? getClassUniqueIds()
          : this.floor.floorNumber >= 3
            ? [
                'runed_plate_armor',
                'scepter_of_storms',
                'infernal_arbalest',
                'frostspire_rod',
                'abyssal_blade',
                'voidsilk_archrobe',
                'valkyrie_cuirass',
                'elderwood_shroud',
              ]
            : [
                'fire_sword',
                'dragon_shield',
                'boots_of_haste',
                'stormcaller_vestments',
                'seraphim_scale_mail',
                'glacierhide_coat',
              ];
      for (let d = 0; d < dropCount; d++) {
        const rid = pickSmartBiasedRelic(relicPool, this.player.vocationId, () => this.rng.next(), 0.7);
        const ilvl =
          computeDropItemLevel(this.floor.floorNumber, { isElite: true, isTerrorized: this.isTerrorized }) +
          (tier >= 4 ? 2 : 1);
        this.spawnLootDrop(be.centerX + (d === 0 ? -18 : 18), be.centerY - 12, rid, 1, false, { itemLevel: ilvl });
        this.emit({ type: 'loot_dropped', itemId: rid, isRare: true, x: be.centerX, y: be.centerY });
        const rDef = getItemDef(rid);
        if (rDef) summary.push(rDef.name);
      }

      const tierRoman = tier === 4 ? 'IV' : tier === 3 ? 'III' : tier === 2 ? 'II' : 'I';
      this.emit({
        type: 'server_log',
        tone: 'loot',
        text: `ABYSSAL BREACH COLLAPSED (TIER ${tierRoman} • ${be.kills} KILLS)! Breach Coffer erupted: ${summary.join(', ')}!`,
      });
    }
  }

  /** Claims 1 of 3 Build-Defining Class Uniques after conquering The Demon Crucible & extracts safely! */
  claimPinnacleUnique(itemId: string): boolean {
    if (this.phase !== 'pinnacle_reward' || !this.pinnacleRewardChoices.includes(itemId)) return false;
    addBackpackItem(this, itemId, 1);
    this.player.gearBackpack = this.player.gearBackpack ?? [];
    this.player.gearBackpack.push(
      rollGearInstance(
        itemId,
        computeDropItemLevel(Math.max(5, this.floor.floorNumber), { isBoss: true }) + 2,
        () => this.rng.next(),
      ),
    );
    this.runDiscoveredRelics.add(itemId);
    this.pinnacleRewardChoices = [];
    this.phase = 'extracted';
    return true;
  }

  private rollWeightedMonster(weights: Array<{ monsterId: string; weight: number }>): string {
    const total = weights.reduce((acc, w) => acc + w.weight, 0);
    let r = this.rng.range(0, total);
    for (const w of weights) {
      r -= w.weight;
      if (r <= 0) return w.monsterId;
    }
    return weights[weights.length - 1]!.monsterId;
  }

  private pickFarSpawnAnchor(): { x: number; y: number } {
    const p = this.player;
    const far = this.map.spawnAnchors.filter(
      (a) => Math.hypot(a.x - p.x, a.y - p.y) > 260,
    );
    const list = far.length > 0 ? far : this.map.spawnAnchors;
    return this.rng.pick(list);
  }

  spawnMonster(defId: string, x: number, y: number): MonsterEntity {
    const def = getMonsterDef(defId);
    const pos = { x, y };
    this.map.resolveCircleCollision(pos, def.radius);
    const hpScale =
      this.getVeteranHpScale() * (def.isBoss ? computeSealModifiers(this.activeSeals).bossHpMult : 1.0);
    const scaledMaxHp = Math.round(def.maxHp * hpScale);
    const entity: MonsterEntity = {
      id: this.nextEntityId++,
      defId,
      x: pos.x,
      y: pos.y,
      vx: 0,
      vy: 0,
      radius: def.radius,
      facing: 'down',
      hp: scaledMaxHp,
      maxHp: scaledMaxHp,
      isBoss: Boolean(def.isBoss),
      bossPhase: def.isBoss ? 1 : undefined,
      hitFlashTimer: 0,
      animTimer: this.rng.range(0, 4),
      attackCooldowns: {},
      telegraph: null,
      statuses: [],
    };
    this.monsters.push(entity);
    this.spatialHash.insert(entity);
    return entity;
  }

  spawnEliteMonster(
    defId: string,
    x: number,
    y: number,
    affix: EliteAffix,
    extraAffixes?: EliteAffix[],
    skipTwin = false,
  ): MonsterEntity {
    const entity = this.spawnMonster(defId, x, y);
    const def = getMonsterDef(defId);
    const allAffixes: EliteAffix[] = [
      'vampiric',
      'molten',
      'hasted',
      'arcane_ward',
      'teleporter',
      'shielding',
    ];
    const targetCount = this.floor.floorNumber >= 8 ? 3 : this.floor.floorNumber >= 5 ? 2 : 1;
    const affixList: EliteAffix[] = [affix];
    if (extraAffixes && extraAffixes.length > 0) {
      for (const ex of extraAffixes) {
        if (!affixList.includes(ex)) affixList.push(ex);
      }
    } else {
      const remaining = allAffixes.filter((a) => !affixList.includes(a));
      while (affixList.length < targetCount && remaining.length > 0) {
        const idx = this.rng.int(0, remaining.length - 1);
        affixList.push(remaining.splice(idx, 1)[0]!);
      }
    }

    entity.eliteAffix = affixList[0];
    entity.eliteAffixes = affixList;
    const apexHpMult = this.atlasMods.apexPredator ? 1.15 : 1.0;
    const multiAffixHpMult = 1 + (affixList.length - 1) * 0.14;
    entity.maxHp = Math.round(entity.maxHp * 1.85 * apexHpMult * multiAffixHpMult);
    entity.hp = entity.maxHp;
    entity.radius = Math.min(26, Math.round(entity.radius * 1.15));

    if (affixList.includes('arcane_ward')) {
      entity.eliteShieldMax = Math.round(entity.maxHp * 0.45);
      entity.eliteShield = entity.eliteShieldMax;
      entity.eliteShieldDelay = 0;
    }
    if (affixList.includes('molten')) {
      entity.moltenTrailTimer = 1.2;
    }
    if (affixList.includes('teleporter')) {
      entity.teleportTimer = 5.5;
    }
    if (affixList.includes('shielding')) {
      entity.shieldingTimer = 5.0;
      entity.shieldingActiveTimer = 0;
    }

    const formatAffix = (a: EliteAffix): string =>
      a === 'vampiric'
        ? 'VAMPIRIC'
        : a === 'molten'
          ? 'MOLTEN'
          : a === 'hasted'
            ? 'HASTED'
            : a === 'arcane_ward'
              ? 'ARCANE-WARDED'
              : a === 'teleporter'
                ? 'TELEPORTER'
                : 'SHIELDING';
    const affixLabel = affixList.map(formatAffix).join(' • ');
    this.emit({
      type: 'elite_spawned',
      monsterId: entity.id,
      name: `${affixLabel} ${def.name.toUpperCase()}`,
      affix: affixList[0]!,
      x: entity.x,
      y: entity.y,
    });
    this.emit({
      type: 'server_log',
      tone: 'danger',
      text: `ELITE CHAMPION: A ${affixLabel} ${def.name} enters the chamber!`,
    });

    // Atlas Path of the Hunter: Twin Champions (25% chance to summon a Twin Elite partner!)
    if (
      !skipTwin &&
      !this.gauntletMeta &&
      this.atlasMods.twinEliteChance > 0 &&
      this.rng.chance(this.atlasMods.twinEliteChance)
    ) {
      const twinPos = this.map.snapToOpenPosition(entity.x + 52, entity.y - 34, entity.radius);
      this.spawnEliteMonster(defId, twinPos.x, twinPos.y, affix, affixList.slice(1), true);
      this.emit({
        type: 'server_log',
        tone: 'raid',
        text: `TWIN CHAMPIONS! A second ${affixLabel} ${def.name} spawns for double spoils!`,
      });
    }

    return entity;
  }

  openShrine(): void {
    if (this.phase === 'playing' && this.bossDefeated) {
      this.phase = 'shrine';
    }
  }

  buyShrineItem(itemId: string): boolean {
    const def = getItemDef(itemId);
    if (!def || this.player.gold < def.shopPrice) return false;
    this.player.gold -= def.shopPrice;
    if (def.category === 'food' && def.consumable?.foodDuration) {
      this.player.foodTimer = Math.min(180, this.player.foodTimer + def.consumable.foodDuration);
    } else {
      addBackpackItem(this, itemId, 1);
    }
    this.emit({
      type: 'server_log',
      tone: 'system',
      text: `Bought ${def.name} for ${def.shopPrice} gold.`,
    });
    return true;
  }

  equipFromBackpack(itemId: string, uid?: string): boolean {
    const def = getItemDef(itemId);
    if (!def || def.category !== 'equipment' || !def.slot) return false;
    const check = canVocationEquip(this.player.vocationId, itemId, this.player.equipment);
    if (!check.ok) {
      this.emit({
        type: 'server_log',
        tone: 'danger',
        text: `Cannot equip ${def.name}: ${check.reason ?? 'Wrong vocation.'}`,
      });
      return false;
    }
    if (!consumeBackpackItem(this, itemId, 1)) return false;

    const p = this.player;
    p.equippedInstances = p.equippedInstances ?? {};
    p.gearBackpack = p.gearBackpack ?? [];

    // Pick exact rolled GearInstance if available (or highest-scoring matching itemId)
    let pickedIdx = uid ? p.gearBackpack.findIndex((g) => g.uid === uid && g.itemId === itemId) : -1;
    if (pickedIdx < 0) {
      let bestScore = -Infinity;
      for (let i = 0; i < p.gearBackpack.length; i++) {
        const g = p.gearBackpack[i]!;
        if (g.itemId === itemId) {
          const sc = getGearInstanceScore(g);
          if (sc > bestScore) {
            bestScore = sc;
            pickedIdx = i;
          }
        }
      }
    }
    const pickedInst = pickedIdx >= 0 ? p.gearBackpack.splice(pickedIdx, 1)[0] : undefined;

    const prev = p.equipment[def.slot];
    const prevInst = p.equippedInstances[def.slot];
    if (prev) addBackpackItem(this, prev, 1);
    if (prevInst) p.gearBackpack.push(prevInst);

    p.equipment[def.slot] = itemId;
    if (pickedInst) {
      p.equippedInstances[def.slot] = pickedInst;
    } else {
      delete p.equippedInstances[def.slot];
    }

    // Auto-unequip incompatible Shield when equipping a 2H Bow/Crossbow!
    if (def.slot === 'weapon' && def.isTwoHanded && p.equipment.shield) {
      const shDef = getItemDef(p.equipment.shield);
      if (shDef?.offhandKind === 'shield') {
        addBackpackItem(this, p.equipment.shield, 1);
        if (p.equippedInstances.shield) {
          p.gearBackpack.push(p.equippedInstances.shield);
          delete p.equippedInstances.shield;
        }
        delete p.equipment.shield;
      }
    }
    return true;
  }

  /** Extract safely to Depot with all carried gear & gold */
  extractToDepot(): void {
    this.phase = 'extracted';
  }

  /** Descend into the next real Biome Floor (-2 Necropolis -> -3 Caldera -> -4 Abyssal Sanctum -> Endless) */
  descendDeeper(extraSeals?: AbyssalSealId[]): void {
    if (extraSeals && extraSeals.length > 0) {
      this.activeSeals = sanitizeSeals([...this.activeSeals, ...extraSeals]);
      this.player.activeSeals = [...this.activeSeals];
    }
    const sealMods = computeSealModifiers(this.activeSeals);
    const nextFloorNum = this.floor.floorNumber + 1;
    this.floor = getFloorDef(nextFloorNum);
    this.isTerrorized = false;
    this.greedAltar.active = false;
    this.greedAltar.completed = false;
    this.breachEvent.active = false;
    this.breachEvent.completed = false;
    this.goblinSpawnedThisFloor = false;
    this.goblinCheckTimer = 24;
    this.twinBossActive = false;
    const mapSeed = this.rng.int(1, 0x7fffffff);
    this.map = new DungeonMap(this.floor, mapSeed);
    const center = this.map.getCenterPx();
    this.player.x = center.x;
    this.player.y = center.y;
    this.monsters = [];
    this.minions = [];
    this.projectiles = [];
    this.groundFields = [];
    this.player.killsThisFloor = 0;
    this.delayedHazards = [];
    this.pendingBossOrbs = [];
    this.pendingTombstonePropId = null;
    this.corpses = [];
    this.lootDrops = [];
    if (this.pinnacleMode === 'demon_crucible') {
      // Handcrafted 6x6 Killbox: immediately awaken 4 Abyssal Demon Lords at the 4 corners!
      this.bossSpawned = true;
      const anchors = this.map.spawnAnchors;
      for (let i = 0; i < 4; i++) {
        const pt = anchors[i % anchors.length] ?? center;
        const lord = this.spawnMonster('abyssal_overlord', pt.x, pt.y);
        lord.maxHp = Math.round(lord.maxHp * 0.42);
        lord.hp = lord.maxHp;
        lord.phasePatternCooldown = 3.2 + i * 1.1;
      }
      this.emit({
        type: 'boss_spawned',
        monsterId: 'abyssal_overlord',
        name: 'FOUR ABYSSAL DEMON LORDS',
        announcement: 'THE DEMON CRUCIBLE SEALS SHUT! Slay all 4 Demon Lords inside the 6×6 iron killbox!',
      });
    } else if (this.pinnacleMode === 'cinder_labyrinth') {
      spawnFloorProps(this);
      spawnCinderLabyrinthSeals(this);
    } else {
      spawnFloorProps(this);
    }
    this.delveStreak += 1;
    this.floorTime = 0;
    this.eliteSpawnTimer =
      (this.floor.floorNumber >= 3 ? 28 : 34) / (sealMods.eliteRateMult * this.atlasMods.eliteRateMult);
    this.bossSpawned = false;
    this.bossDefeated = false;
    this.lastWavePhaseIdx = -1;
    this.surgesTriggered = 0;
    this.bossBellSpawned = false;
    this.waygateSpawned = false;
    this.magmaVentTimer = 10.5;
    this.summonRifts.length = 0;
    this.phase = this.pendingTombstonePropId !== null ? 'tombstone_choice' : 'playing';
    this.emit({
      type: 'server_log',
      tone: 'raid',
      text: `You descend to Floor -${this.floor.floorNumber}: ${this.floor.name}! Ironman Delve Streak ×${this.delveStreak} (+${this.delveStreak * 25}% Gold, +${this.delveStreak * 20}% Rare Relics)!`,
    });
  }

  handlePlayerDeath(killerName: string, hasAoL: boolean): void {
    this.phase = 'dead';
    this.killerName = killerName;
    this.protectedByAoL = hasAoL;

    if (hasAoL) {
      // Consume Amulet of Loss; all other gear & backpack are saved!
      delete this.player.equipment.amulet;
      this.emit({
        type: 'server_log',
        tone: 'raid',
        text: `You were slain by ${killerName}! Your Amulet of Loss shattered to save your EQUIPPED gear! (Backpack loot & unbanked gold were lost.)`,
      });
    } else {
      this.emit({
        type: 'server_log',
        tone: 'raid',
        text: `You are dead. Slain by ${killerName} — all carried equipment and backpack loot were lost!`,
      });
    }

    this.emit({
      type: 'player_died',
      killerName,
      protectedByAoL: hasAoL,
    });
  }
}

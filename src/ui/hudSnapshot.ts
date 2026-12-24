import type { CraftingOrbId, GearInstance } from '../data/affixes';
import {
  listActiveImbuements,
  type ImbuementId,
  type ImbuementSlot,
  type ImbuementTier,
} from '../data/forge';
import { getGauntletTierForScore, type GauntletTier } from '../data/gauntlet';
import type { FallenHeroGrave } from '../data/graves';
import { getMonsterDef } from '../data/monsters';
import type {
  AbyssalSealId,
  BlessingId,
  EquipmentSlot,
  PinnacleMode,
  RelicSetId,
  StatusEffectType,
  UpgradeDef,
  VocationId,
} from '../data/types';
import { computePlayerStats, type DerivedPlayerStats } from '../sim/combat';
import type { GameSimulation } from '../sim/engine';
import { findNearestInteractableProp } from '../sim/props';
import type {
  BreachEventState,
  DungeonPropKind,
  GreedAltarState,
  InventoryStack,
  RunPhase,
} from '../sim/types';

export interface ServerLogLine {
  id: number;
  tone: 'loot' | 'raid' | 'system' | 'danger';
  text: string;
}

export interface HudSnapshot {
  phase: RunPhase;
  vocationId: VocationId;
  level: number;
  xp: number;
  xpToNext: number;
  expeditionRank: number;
  expeditionXp: number;
  expeditionXpToNext: number;
  delveStreak: number;
  rerollTokens: number;
  waygateActive: boolean;
  bossBellActive: boolean;
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  gold: number;
  kills: number;
  foodTimer: number;
  floorNumber: number;
  floorName: string;
  floorTime: number;
  elapsedSeconds: number;
  bossSpawnTime: number;
  bossSpawned: boolean;
  bossDefeated: boolean;
  bossHp: number;
  bossMaxHp: number;
  bossName: string;
  bossDefId: string;
  bossPhase: 1 | 2;
  bossPhaseInvuln: boolean;
  bossEmbersEarned: number;
  activeImbuements: Array<{
    slot: ImbuementSlot;
    id: ImbuementId;
    tier: ImbuementTier;
    roman: 'I' | 'II' | 'III';
    shortTag: string;
    name: string;
    colorHex: string;
  }>;
  shieldedHitsThisCycle: number;
  unlockedSpells: string[];
  groupCooldowns: {
    attack: number;
    healing: number;
    support: number;
    potion: number;
  };
  spellCooldowns: Record<string, number>;
  equipment: Partial<Record<EquipmentSlot, string>>;
  equippedInstances: Partial<Record<EquipmentSlot, GearInstance>>;
  backpack: InventoryStack[];
  gearBackpack: GearInstance[];
  statuses: Array<{ type: StatusEffectType; remaining: number }>;
  stats: DerivedPlayerStats;
  /** Fractional skill progress [0, 1) for live RPG skill bars */
  skillProgress: {
    melee: number;
    distance: number;
    shielding: number;
    magicLevel: number;
  };
  upgradeStacks: Record<string, number>;
  pendingUpgradeChoices: UpgradeDef[];
  lastLevelUnlockedSpells: string[];
  lastLevelHpGain: number;
  lastLevelManaGain: number;
  killerName: string;
  protectedByAoL: boolean;
  preservationActive: boolean;
  isPromoted: boolean;
  activeBlessings: BlessingId[];
  activeSeals: AbyssalSealId[];
  activeSets: RelicSetId[];
  bloodPactActive: boolean;
  phoenixSparkAvailable: boolean;
  pendingTombstone: { propId: number; grave: FallenHeroGrave } | null;
  consecratedThisRun: number;
  gauntlet?: {
    dateKey: string;
    seedCode: string;
    title: string;
    isOfficial: boolean;
    score: number;
    tier: GauntletTier;
  };
  nearestPropLabel?: string;
  nearestPropKind?: DungeonPropKind;
  isTerrorized: boolean;
  pinnacleMode?: PinnacleMode;
  pinnacleCleared?: PinnacleMode;
  abyssalKeysEarned: number;
  orbsEarned: Record<CraftingOrbId, number>;
  labyrinthSealsLit: number;
  pinnacleRewardChoices: string[];
  greedAltar: GreedAltarState;
  breachEvent: BreachEventState;
  activeGoblin: {
    hp: number;
    maxHp: number;
    escapeRemaining: number;
    alerted: boolean;
  } | null;
}

export function buildHudSnapshot(sim: GameSimulation): HudSnapshot {
  const p = sim.player;
  const boss = sim.monsters.find((m) => m.isBoss && m.hp > 0);
  const nearestProp = findNearestInteractableProp(sim, 88);
  const stats = computePlayerStats(p);

  return {
    phase: sim.phase,
    vocationId: p.vocationId,
    level: p.level,
    xp: p.xp,
    xpToNext: p.xpToNext,
    expeditionRank: sim.expeditionRank,
    expeditionXp: sim.expeditionXp,
    expeditionXpToNext: sim.expeditionXpToNext,
    delveStreak: sim.delveStreak,
    rerollTokens: p.rerollTokens ?? 0,
    waygateActive: sim.props.some((pr) => pr.kind === 'waygate' && pr.state === 'intact'),
    bossBellActive: sim.props.some((pr) => pr.kind === 'boss_bell' && pr.state === 'intact'),
    hp: Math.ceil(p.hp),
    maxHp: Math.ceil(p.maxHp),
    mana: Math.floor(p.mana),
    maxMana: Math.floor(p.maxMana),
    gold: p.gold,
    kills: sim.totalKills,
    foodTimer: p.foodTimer,
    floorNumber: sim.floor.floorNumber,
    floorName: sim.floor.name,
    floorTime: sim.floorTime,
    elapsedSeconds: sim.elapsedTime,
    bossSpawnTime: sim.floor.bossSpawnTime,
    bossSpawned: sim.bossSpawned,
    bossDefeated: sim.bossDefeated,
    bossHp: boss ? Math.ceil(boss.hp) : 0,
    bossMaxHp: boss ? Math.ceil(boss.maxHp) : 0,
    bossName: boss ? getMonsterDef(boss.defId).name.toUpperCase() : '',
    bossDefId: boss ? boss.defId : '',
    bossPhase: boss?.bossPhase ?? 1,
    bossPhaseInvuln: Boolean(boss && (boss.phaseInvulnTimer ?? 0) > 0),
    bossEmbersEarned: sim.bossEmbersEarned,
    activeImbuements: listActiveImbuements(p.activeImbuements).map((entry) => ({
      slot: entry.slot,
      id: entry.def.id,
      tier: entry.tier,
      roman: entry.roman,
      shortTag: entry.def.shortTag,
      name: entry.def.name,
      colorHex: entry.def.colorHex,
    })),
    shieldedHitsThisCycle: p.shieldedHitsThisCycle,
    unlockedSpells: [...p.unlockedSpells],
    groupCooldowns: { ...p.groupCooldowns },
    spellCooldowns: { ...p.spellCooldowns },
    equipment: { ...p.equipment },
    equippedInstances: { ...(p.equippedInstances ?? {}) },
    backpack: p.backpack.map((s) => ({ ...s })),
    gearBackpack: (p.gearBackpack ?? []).map((g) => ({ ...g, affixes: g.affixes.map((a) => ({ ...a })) })),
    statuses: p.statuses.map((s) => ({ type: s.type, remaining: s.remaining })),
    stats,
    skillProgress: {
      melee: p.meleeSkill - Math.floor(p.meleeSkill),
      distance: p.distanceSkill - Math.floor(p.distanceSkill),
      shielding: p.shieldingSkill - Math.floor(p.shieldingSkill),
      magicLevel: p.magicLevel - Math.floor(p.magicLevel),
    },
    upgradeStacks: { ...p.upgradeStacks },
    pendingUpgradeChoices: [...sim.pendingUpgradeChoices],
    lastLevelUnlockedSpells: [...sim.lastLevelUnlockedSpells],
    lastLevelHpGain: sim.lastLevelHpGain,
    lastLevelManaGain: sim.lastLevelManaGain,
    killerName: sim.killerName,
    protectedByAoL: sim.protectedByAoL,
    preservationActive: p.activeBlessings.includes('preservation'),
    isPromoted: p.isPromoted,
    activeBlessings: [...p.activeBlessings],
    activeSeals: [...sim.activeSeals],
    activeSets: [...stats.activeSets],
    bloodPactActive: p.bloodPactActive,
    phoenixSparkAvailable: p.phoenixSparkAvailable,
    pendingTombstone: (() => {
      if (sim.pendingTombstonePropId === null) return null;
      const pr = sim.props.find(
        (x) => x.id === sim.pendingTombstonePropId && x.kind === 'tombstone' && x.grave,
      );
      return pr?.grave ? { propId: pr.id, grave: pr.grave } : null;
    })(),
    consecratedThisRun: sim.consecratedThisRun,
    gauntlet: sim.gauntletMeta
      ? (() => {
          const score = sim.getGauntletScore();
          return {
            dateKey: sim.gauntletMeta.dateKey,
            seedCode: sim.gauntletMeta.seedCode,
            title: sim.gauntletMeta.title,
            isOfficial: sim.gauntletMeta.isOfficial,
            score,
            tier: getGauntletTierForScore(score),
          };
        })()
      : undefined,
    nearestPropLabel: nearestProp?.label,
    nearestPropKind: nearestProp?.kind,
    isTerrorized: sim.isTerrorized,
    pinnacleMode: sim.pinnacleMode,
    pinnacleCleared: sim.pinnacleCleared,
    abyssalKeysEarned: sim.abyssalKeysEarned,
    orbsEarned: { ...sim.orbsEarned },
    labyrinthSealsLit: sim.labyrinthSealsLit,
    pinnacleRewardChoices: [...sim.pinnacleRewardChoices],
    greedAltar: { ...sim.greedAltar },
    breachEvent: { ...sim.breachEvent },
    activeGoblin: (() => {
      const gob = sim.monsters.find((m) => m.isTreasureGoblin && m.hp > 0);
      if (!gob) return null;
      return {
        hp: Math.ceil(gob.hp),
        maxHp: Math.ceil(gob.maxHp),
        escapeRemaining: gob.goblinEscapeTimer ?? 14,
        alerted: Boolean(gob.goblinAlerted),
      };
    })(),
  };
}

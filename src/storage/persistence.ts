import {
  applyAbyssalCorruption,
  applyChaosReforge,
  applyExaltSlam,
  getGearInstanceScore,
  rollGearInstance,
  sanitizeGearInstance,
  type CraftingOrbId,
  type GearInstance,
  type LootFilterMode,
} from '../data/affixes';
import {
  ATLAS_NODES,
  ATLAS_RESPEC_GOLD_COST,
  MAX_ATLAS_POINTS,
  sanitizeAtlasNodes,
  type AtlasNodeId,
} from '../data/atlas';
import {
  CHAOS_CRAFT_DUST,
  CHAOS_CRAFT_GOLD,
  computeDuplicateSalvagePlan,
  createDefaultForgeState,
  EXALT_CRAFT_DUST,
  EXALT_CRAFT_EMBERS,
  getSalvageDustValue,
  IMBUEMENT_TIER_COSTS,
  IMBUEMENTS,
  isSalvageableEquipment,
  isValidImbuementId,
  isValidImbuementTier,
  type ActiveImbuement,
  type ForgeState,
  type ImbuementId,
  type ImbuementSlot,
  type ImbuementTier,
} from '../data/forge';
import { canVocationEquip, getItemDef } from '../data/items';
import {
  getBountyDelta,
  getPreviousUtcDateKey,
  getUtcDateKey,
  type GauntletTier,
  type HauntedGhostTrail,
} from '../data/gauntlet';
import { resolveKillerMonsterId, type FallenHeroGrave } from '../data/graves';
import { MASTERY_BY_ID, type MasteryTierLevel } from '../data/masteries';
import { MONSTERS } from '../data/monsters';
import {
  ABYSSAL_CONTRACTS,
  CODEX_CRAFT_DUST_COST,
  CODEX_CRAFT_GOLD_COST,
  getUnownedCodexRelics,
  KARMA_REROLL_TOKEN_COST,
  SMUGGLER_REROLL_COST,
  SOUL_ANCHOR_DUST_COST,
  SOUL_ANCHOR_EMBER_COST,
} from '../data/smuggler';
import type { BlessingId, ChosenVocationId, EquipmentSlot, PinnacleMode, VocationId } from '../data/types';
import type { RunSummary } from '../sim/engine';
import type { InventoryStack } from '../sim/types';

/**
 * Contract interface prepared for Phase B authoritative cloud backend (Supabase / Postgres).
 * On run start, the backend escrows staged gear/blessings and returns a signed seed;
 * on run end, deterministic simulation replay validates kills, XP, loot, and death.
 */
export interface AuthoritativeRunEscrowContract {
  runId: string;
  seed: number;
  heroId: string;
  floorNumber: number;
  escrowedEquipment: Partial<Record<EquipmentSlot, string>>;
  escrowedBackpack: InventoryStack[];
  escrowedBlessings: BlessingId[];
  issuedAt: number;
}

function clampFiniteInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

function clampFiniteFloat(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

export type TouchControlsMode = 'auto' | 'on' | 'off';

export type KeybindPreset = 'classic' | 'compact';

export type CloakAccentId = 'crimson' | 'sapphire' | 'emerald' | 'amber' | 'obsidian';

export interface CharacterProfile {
  id: string;
  /** Globally unique character name used for live Sanctuary Hall presence & leaderboards */
  name: string;
  /** Server-issued cryptographic ownership token proving ownership of `name` on WS join */
  nameToken?: string;
  /** True for 1-click "Play in 5 Seconds" Nameless Delver before claiming a permanent Hero Name */
  isProvisional?: boolean;
  /** Starts as 'adventurer' (Ashgate Novice Trial Lv.1–7), permanently chosen at Level 8! */
  vocationId: VocationId;
  cloakAccent: CloakAccentId;
  level: number;
  xp: number;
  meleeSkill: number;
  distanceSkill: number;
  shieldingSkill: number;
  magicLevel: number;
  activeTitle: string;
  /** Character-bound active Temple Blessings (dying on an alt never strips another hero!) */
  activeBlessings: BlessingId[];
  /** Character-bound active Forge Imbuements (dying on an alt never shatters a main's Tier III!) */
  activeImbuements: Partial<Record<ImbuementSlot, ActiveImbuement>>;
  /** Permanent Vocation Mastery choices unlocked at Levels 12, 16, and 20 */
  masteries: Partial<Record<MasteryTierLevel, string>>;
  /** One-time Soul-Anchor forged at Vorak protecting Tier II–III Imbuements on death */
  soulAnchorActive: boolean;
  /** Sanctified Reroll Tokens purchased with Consecration Karma at Priestess Lyssa */
  rerollTokens: number;
  createdAt: number;
}

export interface DailyGauntletProfile {
  /** UTC date key (YYYY-MM-DD) of the player's latest official Gauntlet attempt */
  lastOfficialDate: string;
  /** Official scored run score for `lastOfficialDate` */
  officialScore: number;
  /** Best score achieved today (official or practice) */
  bestTodayScore: number;
  /** Highest reward tier already paid out today */
  claimedTier: GauntletTier;
  /** Consecutive UTC days completing a Daily Sunken Gauntlet attempt */
  streak: number;
  /** UTC date key of the latest streak increment */
  lastStreakDate: string;
  /** Epoch ms when the gleaming 24h Golden Gauntlet Crown Aura expires */
  crownExpiresAt: number;
  /** Player's latest recorded Ghost trail for today's seed (raced in Practice runs!) */
  savedGhost?: HauntedGhostTrail;
}

export interface UserSettings {
  muted: boolean;
  sfxVolume: number;
  musicMuted: boolean;
  musicVolume: number;
  screenShake: boolean;
  hitStop: boolean;
  reducedMotion: boolean;
  autoLockTarget: boolean;
  showHauntedGhosts: boolean;
  touchControlsMode: TouchControlsMode;
  keybindPreset: KeybindPreset;
  lootFilter: LootFilterMode;
}

export interface DepotState {
  version: 2;
  gold: number;
  stash: InventoryStack[];
  /** Rolled equipment GearInstances (Milestone 7.0A — every dropped weapon/armor/ring/relic has unique affixes!) */
  gearStash: GearInstance[];
  bestiaryKills: Record<string, number>;
  /** Permanent list of discovered Rare/Epic/Legendary relic IDs */
  discoveredRelics: string[];
  /** Multi-character roster (each starts Lv.1 Adventurer -> chooses Vocation at Lv.8) */
  characters: CharacterProfile[];
  /** Currently selected active character ID (empty string prompts Character Creation) */
  activeCharacterId: string;
  /** Active character's custom Sanctuary nickname (kept synced with active character!) */
  heroName: string;
  /** Equipped earned Bestiary/Boss title shown in Sanctuary Hall */
  activeTitle: string;
  runHistory: RunSummary[];
  settings: UserSettings;
  lastVocation: VocationId;
  /** Permanently promoted vocations purchased at the Sanctuary Vocation Altar */
  promotedVocations: VocationId[];
  /** Mirror of active character's Temple Blessings (per-character source of truth on CharacterProfile) */
  activeBlessings: BlessingId[];
  /** Highest floor unlocked for direct Catacombs Stairs waypoint descent (1..4 campaign, 5+ Endless Abyssal Depths!) */
  unlockedMaxFloor: number;
  /** Deepest Endless Abyssal Depth conquered (0 if Floor -4 not yet cleared, 4+ once Abyssal Overlord falls!) */
  deepestAbyssDepth: number;
  /** Abyssal Seal Keys earned from Floor -4 / Endless / Terrorized / Sealed Bosses to enter Pinnacle Portals */
  abyssalKeys: number;
  /** Pinnacle Quest Portal completion counters */
  pinnacleClears: Record<PinnacleMode, number>;
  /** Account-wide allocated 18-Node Abyssal Atlas Tree nodes (Milestone 7.0B) */
  atlasNodes: AtlasNodeId[];
  /** True once player has slain at least one Raid Boss (unlocks permanent Promotions) */
  cinderlordDefeated: boolean;
  /** Permanent Consecration Karma earned by honoring Fallen Hero Tombstones (1/5/15 tiers!) */
  consecrationKarma: number;
  /** Local history of unprotected Fallen Hero Graves (spawnable in future runs!) */
  fallenGraves: FallenHeroGrave[];
  /** Daily Seeded Sunken Gauntlet progress, Streak, Bounty & 24h Champion Crown */
  dailyGauntlet: DailyGauntletProfile;
  /** Blacksmith Vorak's Temple Forge Dust, Boss Embers & Active Character's Imbuements mirror */
  forge: ForgeState;
  /** ISO week keys of claimed Weekly Server-Wide World Oath prestige titles/crests */
  claimedWorldOaths: string[];
  /** Locally muted hero names in Ashgate Temple chat */
  mutedPlayers: string[];
  /** Seed for Ashgate Smuggler rotating 3-slot relic offers (advances per extraction or 250 gp reroll) */
  smugglerSeed: number;
  /** Slot keys already purchased in the current Smuggler rotation */
  smugglerBoughtKeys: string[];
  /** Claimed Abyssal Contract IDs */
  completedContracts: string[];
}

const STORAGE_KEY = 'survivor_hardcore_depot_v1';

export function getActiveCharacter(depot: DepotState): CharacterProfile | null {
  if (!depot.characters.length) return null;
  return depot.characters.find((c) => c.id === depot.activeCharacterId) ?? depot.characters[0] ?? null;
}

export function createNewCharacterProfile(
  name: string,
  cloakAccent: CloakAccentId = 'crimson',
  nameToken?: string,
  isProvisional = false,
): CharacterProfile {
  return {
    id: `hero_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim().slice(0, 18),
    ...(nameToken ? { nameToken } : {}),
    ...(isProvisional ? { isProvisional: true } : {}),
    vocationId: 'adventurer',
    cloakAccent,
    level: 1,
    xp: 0,
    meleeSkill: 16,
    distanceSkill: 14,
    shieldingSkill: 15,
    magicLevel: 5,
    activeTitle: '',
    activeBlessings: [],
    activeImbuements: {},
    masteries: {},
    soulAnchorActive: false,
    rerollTokens: 0,
    createdAt: Date.now(),
  };
}

function sanitizeMasteries(
  raw: unknown,
  vocationId: VocationId,
): Partial<Record<MasteryTierLevel, string>> {
  const out: Partial<Record<MasteryTierLevel, string>> = {};
  if (!raw || typeof raw !== 'object' || vocationId === 'adventurer') return out;
  const rec = raw as Record<string, unknown>;
  for (const tier of [12, 16, 20] as const) {
    const id = rec[String(tier)];
    if (typeof id === 'string') {
      const def = MASTERY_BY_ID[id];
      if (def && def.vocationId === vocationId && def.tier === tier) {
        out[tier] = id;
      }
    }
  }
  return out;
}

function sanitizeBlessingsList(raw: unknown): BlessingId[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter((b): b is BlessingId => b === 'preservation' || b === 'phoenix' || b === 'wisdom'),
    ),
  );
}

function sanitizeImbuementMap(raw: unknown): Partial<Record<ImbuementSlot, ActiveImbuement>> {
  const out: Partial<Record<ImbuementSlot, ActiveImbuement>> = {};
  if (!raw || typeof raw !== 'object') return out;
  const rec = raw as Record<string, { id?: unknown; tier?: unknown } | undefined>;
  for (const slot of ['weapon', 'armor', 'offhand'] as const) {
    const entry = rec[slot];
    if (
      entry &&
      typeof entry.id === 'string' &&
      isValidImbuementId(entry.id) &&
      IMBUEMENTS[entry.id].slot === slot &&
      isValidImbuementTier(entry.tier)
    ) {
      out[slot] = { id: entry.id, tier: entry.tier };
    }
  }
  return out;
}

/**
 * Switches active character AND synchronizes `depot.activeBlessings`, `depot.forge.activeImbuements`,
 * `depot.heroName`, `depot.activeTitle`, and `depot.lastVocation` cleanly to that hero's own bindings.
 */
export function selectActiveCharacter(depot: DepotState, characterId: string): DepotState {
  const target = depot.characters.find((c) => c.id === characterId);
  if (!target) return depot;
  const prevForge = depot.forge ?? createDefaultForgeState();
  const next: DepotState = {
    ...depot,
    activeCharacterId: target.id,
    heroName: target.name,
    activeTitle: target.activeTitle,
    lastVocation: target.vocationId,
    activeBlessings: [...(target.activeBlessings ?? [])],
    forge: {
      ...prevForge,
      activeImbuements: { ...(target.activeImbuements ?? {}) },
    },
  };
  saveDepot(next);
  return next;
}

export function setActiveCharacterBlessings(depot: DepotState, blessings: BlessingId[]): DepotState {
  const clean = sanitizeBlessingsList(blessings);
  const characters = depot.characters.map((c) =>
    c.id === depot.activeCharacterId ? { ...c, activeBlessings: clean } : c,
  );
  return {
    ...depot,
    characters,
    activeBlessings: clean,
  };
}

export function createDefaultDepot(): DepotState {
  return {
    version: 2,
    gold: 120,
    stash: [
      { itemId: 'health_potion', count: 3 },
      { itemId: 'mana_potion', count: 3 },
      { itemId: 'rune_death', count: 2 },
    ],
    gearStash: [],
    bestiaryKills: {},
    discoveredRelics: [],
    characters: [],
    activeCharacterId: '',
    heroName: 'Adventurer',
    activeTitle: '',
    runHistory: [],
    settings: {
      muted: false,
      sfxVolume: 0.55,
      musicMuted: false,
      musicVolume: 0.38,
      screenShake: true,
      hitStop: true,
      reducedMotion: false,
      autoLockTarget: true,
      showHauntedGhosts: true,
      touchControlsMode: 'auto',
      keybindPreset: 'classic',
      lootFilter: 'all',
    },
    lastVocation: 'adventurer',
    promotedVocations: [],
    activeBlessings: [],
    unlockedMaxFloor: 1,
    deepestAbyssDepth: 0,
    abyssalKeys: 0,
    pinnacleClears: { demon_crucible: 0, cinder_labyrinth: 0 },
    atlasNodes: [],
    cinderlordDefeated: false,
    consecrationKarma: 0,
    fallenGraves: [],
    dailyGauntlet: {
      lastOfficialDate: '',
      officialScore: 0,
      bestTodayScore: 0,
      claimedTier: 'none',
      streak: 0,
      lastStreakDate: '',
      crownExpiresAt: 0,
    },
    forge: createDefaultForgeState(),
    claimedWorldOaths: [],
    mutedPlayers: [],
    smugglerSeed: 1,
    smugglerBoughtKeys: [],
    completedContracts: [],
  };
}

function isValidVocation(v: unknown): v is VocationId {
  return (
    v === 'adventurer' ||
    v === 'knight' ||
    v === 'sorcerer' ||
    v === 'paladin' ||
    v === 'druid'
  );
}

export function sanitizeDepotObject(parsed: Partial<DepotState>): DepotState {
  const base = createDefaultDepot();
  const migrateItemId = (id: string) =>
    id === 'rune_sd'
      ? 'rune_death'
      : id === 'rune_gfb'
        ? 'rune_fireball'
        : id === 'rune_mwall'
          ? 'rune_barrier'
          : id;
  const rawStash = Array.isArray(parsed.stash) ? parsed.stash : base.stash;
  const stash: InventoryStack[] = [];
  for (const s of rawStash) {
    if (!s || typeof s.itemId !== 'string') continue;
    const id = migrateItemId(s.itemId);
    // Whitelist strictly against real item catalog & finite stack bounds
    if (!getItemDef(id)) continue;
    const count = clampFiniteInt(s.count, 1, 999, 0);
    if (count <= 0) continue;
    const found = stash.find((x) => x.itemId === id);
    if (found) found.count = Math.min(999, found.count + count);
    else stash.push({ itemId: id, count });
  }

  const legacyBlessings = sanitizeBlessingsList(parsed.activeBlessings);
  const legacyImbuements = sanitizeImbuementMap(parsed.forge?.activeImbuements);

  let characters: CharacterProfile[] = [];
  if (Array.isArray(parsed.characters)) {
    characters = parsed.characters
      .filter((c): c is CharacterProfile => Boolean(c && typeof c.name === 'string' && c.name.trim()))
      .slice(0, 12)
      .map((c) => ({
        id: typeof c.id === 'string' ? c.id.slice(0, 48) : `hero_${Math.random().toString(36).slice(2, 8)}`,
        name: c.name.trim().slice(0, 18),
        ...(typeof c.nameToken === 'string' && c.nameToken.length >= 16
          ? { nameToken: c.nameToken.slice(0, 96) }
          : {}),
        ...(c.isProvisional ? { isProvisional: true } : {}),
        vocationId: isValidVocation(c.vocationId) ? c.vocationId : 'adventurer',
        cloakAccent:
          c.cloakAccent === 'sapphire' ||
          c.cloakAccent === 'emerald' ||
          c.cloakAccent === 'amber' ||
          c.cloakAccent === 'obsidian'
            ? c.cloakAccent
            : 'crimson',
        level: clampFiniteInt(c.level, 1, 200, 1),
        xp: clampFiniteInt(c.xp, 0, 10_000_000, 0),
        meleeSkill: clampFiniteFloat(c.meleeSkill, 1, 150, 16),
        distanceSkill: clampFiniteFloat(c.distanceSkill, 1, 150, 14),
        shieldingSkill: clampFiniteFloat(c.shieldingSkill, 1, 150, 15),
        magicLevel: clampFiniteFloat(c.magicLevel, 1, 150, 5),
        activeTitle: typeof c.activeTitle === 'string' ? c.activeTitle.slice(0, 24) : '',
        activeBlessings: sanitizeBlessingsList(c.activeBlessings),
        activeImbuements: sanitizeImbuementMap(c.activeImbuements),
        masteries: sanitizeMasteries(c.masteries, isValidVocation(c.vocationId) ? c.vocationId : 'adventurer'),
        soulAnchorActive: Boolean(c.soulAnchorActive),
        rerollTokens: clampFiniteInt(c.rerollTokens, 0, 20, 0),
        createdAt: clampFiniteInt(c.createdAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      }));
  } else if (
    typeof parsed.heroName === 'string' &&
    parsed.heroName.trim().length > 0 &&
    parsed.heroName.trim() !== 'Adventurer'
  ) {
    // Seamlessly migrate legacy veteran saves into a CharacterProfile slot!
    const migratedVoc: VocationId = isValidVocation(parsed.lastVocation)
      ? parsed.lastVocation
      : 'knight';
    const legacyBestLv = Array.isArray(parsed.runHistory)
      ? parsed.runHistory.reduce((m, r) => Math.max(m, r.level || 1), 8)
      : 8;
    characters = [
      {
        id: 'hero_migrated_1',
        name: parsed.heroName.trim().slice(0, 18),
        vocationId: migratedVoc,
        cloakAccent: 'crimson',
        level: migratedVoc === 'adventurer' ? 1 : Math.max(8, legacyBestLv),
        xp: 0,
        meleeSkill: 20,
        distanceSkill: 18,
        shieldingSkill: 18,
        magicLevel: migratedVoc === 'sorcerer' || migratedVoc === 'druid' ? 15 : 6,
        activeTitle: typeof parsed.activeTitle === 'string' ? parsed.activeTitle.slice(0, 24) : '',
        activeBlessings: [...legacyBlessings],
        activeImbuements: { ...legacyImbuements },
        masteries: {},
        soulAnchorActive: false,
        rerollTokens: 0,
        createdAt: Date.now(),
      },
    ];
  }

  const dedupChars: CharacterProfile[] = [];
  const seenCharIds = new Set<string>();
  for (const c of characters) {
    if (seenCharIds.has(c.id)) continue;
    seenCharIds.add(c.id);
    dedupChars.push(c);
  }

  const activeCharacterId =
    typeof parsed.activeCharacterId === 'string' &&
    dedupChars.some((c) => c.id === parsed.activeCharacterId)
      ? parsed.activeCharacterId
      : dedupChars[0]?.id ?? '';

  // v1 -> v2 migration: move legacy account-wide Blessings & Imbuements onto the active character!
  const isLegacyV1 = (parsed.version as number | undefined) !== 2;
  const migratedChars = dedupChars.map((c) => {
    if (c.id !== activeCharacterId) return c;
    const migratedBlessings =
      c.activeBlessings.length > 0 ? c.activeBlessings : isLegacyV1 ? legacyBlessings : c.activeBlessings;
    const migratedImb =
      Object.keys(c.activeImbuements).length > 0
        ? c.activeImbuements
        : isLegacyV1
          ? legacyImbuements
          : c.activeImbuements;
    return {
      ...c,
      activeBlessings: migratedBlessings,
      activeImbuements: migratedImb,
    };
  });

  const activeChar = migratedChars.find((c) => c.id === activeCharacterId) ?? null;

  const cleanBestiary: Record<string, number> = {};
  if (parsed.bestiaryKills && typeof parsed.bestiaryKills === 'object') {
    for (const [mid, cnt] of Object.entries(parsed.bestiaryKills)) {
      if (MONSTERS[mid]) {
        cleanBestiary[mid] = clampFiniteInt(cnt, 0, 999_999, 0);
      }
    }
  }

  const cleanRunHistory: RunSummary[] = [];
  if (Array.isArray(parsed.runHistory)) {
    for (const r of parsed.runHistory.slice(0, 20)) {
      if (!r || typeof r !== 'object') continue;
      cleanRunHistory.push({
        vocationId: isValidVocation(r.vocationId) ? r.vocationId : 'knight',
        level: clampFiniteInt(r.level, 1, 200, 1),
        elapsedSeconds: clampFiniteInt(r.elapsedSeconds, 0, 86400, 0),
        kills: clampFiniteInt(r.kills, 0, 999_999, 0),
        gold: clampFiniteInt(r.gold, 0, 9_999_999, 0),
        floorNumber: clampFiniteInt(r.floorNumber, 1, 50, 1),
        bossDefeated: Boolean(r.bossDefeated),
        ...(typeof r.killerName === 'string' ? { killerName: r.killerName.slice(0, 48) } : {}),
        ...(typeof r.expeditionRank === 'number' ? { expeditionRank: Math.max(1, Math.floor(r.expeditionRank)) } : {}),
        ...(typeof r.delveStreak === 'number' ? { delveStreak: Math.max(0, Math.floor(r.delveStreak)) } : {}),
        ...(typeof r.protectedByAoL === 'boolean' ? { protectedByAoL: r.protectedByAoL } : {}),
      });
    }
  }

  const rawSettings = (parsed.settings && typeof parsed.settings === 'object'
    ? parsed.settings
    : {}) as Partial<UserSettings>;
  const cleanSettings: UserSettings = {
    muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : base.settings.muted,
    sfxVolume: clampFiniteFloat(rawSettings.sfxVolume, 0, 1, base.settings.sfxVolume),
    musicMuted:
      typeof rawSettings.musicMuted === 'boolean' ? rawSettings.musicMuted : base.settings.musicMuted,
    musicVolume: clampFiniteFloat(rawSettings.musicVolume, 0, 1, base.settings.musicVolume),
    screenShake:
      typeof rawSettings.screenShake === 'boolean' ? rawSettings.screenShake : base.settings.screenShake,
    hitStop: typeof rawSettings.hitStop === 'boolean' ? rawSettings.hitStop : base.settings.hitStop,
    reducedMotion:
      typeof rawSettings.reducedMotion === 'boolean'
        ? rawSettings.reducedMotion
        : base.settings.reducedMotion,
    autoLockTarget:
      typeof rawSettings.autoLockTarget === 'boolean'
        ? rawSettings.autoLockTarget
        : base.settings.autoLockTarget,
    showHauntedGhosts:
      typeof rawSettings.showHauntedGhosts === 'boolean'
        ? rawSettings.showHauntedGhosts
        : base.settings.showHauntedGhosts,
    touchControlsMode:
      rawSettings.touchControlsMode === 'on' || rawSettings.touchControlsMode === 'off'
        ? rawSettings.touchControlsMode
        : 'auto',
    keybindPreset: rawSettings.keybindPreset === 'compact' ? 'compact' : 'classic',
    lootFilter:
      rawSettings.lootFilter === 'hide_common' || rawSettings.lootFilter === 'rare_plus'
        ? rawSettings.lootFilter
        : 'all',
  };

  // Milestone 7.0A: Rolled GearInstance Vault + Clean Zero-Bloat Migration for pre-7.0 saves!
  const safeUnlockedFloor = Math.max(
    clampFiniteInt(parsed.unlockedMaxFloor, 1, 99, 1),
    (cleanBestiary.abyssal_overlord ?? 0) >= 1 ? 5 : 1,
  );
  let migratedDustBonus = 0;
  let gearStash: GearInstance[] = [];
  if (Array.isArray(parsed.gearStash)) {
    const seenUids = new Set<string>();
    for (const rawG of parsed.gearStash) {
      const cleanG = sanitizeGearInstance(rawG);
      if (!cleanG || seenUids.has(cleanG.uid)) continue;
      seenUids.add(cleanG.uid);
      gearStash.push(cleanG);
      if (gearStash.length >= 300) break;
    }
  } else {
    // First-time 7.0A migration: keep 1 clean rolled GearInstance per distinct equipment itemId
    // (or exact copies of Amulet of Loss up to 10) & convert unrolled duplicate gear stacks into Abyssal Dust!
    const migIlvl = Math.max(2, Math.min(12, safeUnlockedFloor * 2));
    const remainingSupplies: InventoryStack[] = [];
    for (const s of stash) {
      const def = getItemDef(s.itemId);
      if (def?.category === 'equipment') {
        let h = 2166136261 >>> 0;
        for (let k = 0; k < s.itemId.length; k++) {
          h = Math.imul(h ^ s.itemId.charCodeAt(k), 16777619) >>> 0;
        }
        const detRng = () => {
          h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
          return h / 0x100000000;
        };
        if (s.itemId === 'amulet_of_loss') {
          const copies = Math.min(10, s.count);
          for (let c = 0; c < copies; c++) {
            gearStash.push(
              rollGearInstance(s.itemId, migIlvl, detRng, { uid: `mig_aol_${c + 1}` }),
            );
          }
        } else {
          gearStash.push(
            rollGearInstance(s.itemId, migIlvl, detRng, { uid: `mig_${s.itemId}` }),
          );
          if (s.count > 1 && isSalvageableEquipment(s.itemId)) {
            migratedDustBonus += (s.count - 1) * getSalvageDustValue(s.itemId);
          }
        }
      } else {
        remainingSupplies.push(s);
      }
    }
    stash.length = 0;
    stash.push(...remainingSupplies);
  }
  const hasVeteranOrbSeed =
    parsed.forge?.chaosOrbs === undefined &&
    ((cleanBestiary.abyssal_overlord ?? 0) >= 1 || safeUnlockedFloor >= 4);

  const resolvedBlessings = activeChar ? [...activeChar.activeBlessings] : legacyBlessings;
  const resolvedImbuements = activeChar ? { ...activeChar.activeImbuements } : legacyImbuements;

  return {
    version: 2,
    gold: clampFiniteInt(parsed.gold, 0, 9_999_999, base.gold),
    stash,
    gearStash,
    bestiaryKills: cleanBestiary,
    discoveredRelics: Array.from(
      new Set(
        Array.isArray(parsed.discoveredRelics)
          ? parsed.discoveredRelics.filter((x): x is string => typeof x === 'string' && Boolean(getItemDef(x)))
          : [],
      ),
    ),
    characters: migratedChars,
    activeCharacterId,
    heroName:
      activeChar?.name ??
      (typeof parsed.heroName === 'string' && parsed.heroName.trim().length > 0
        ? parsed.heroName.trim().slice(0, 18)
        : base.heroName),
    activeTitle:
      activeChar?.activeTitle ??
      (typeof parsed.activeTitle === 'string' ? parsed.activeTitle.slice(0, 24) : ''),
    runHistory: cleanRunHistory,
    settings: cleanSettings,
    lastVocation: activeChar?.vocationId ?? (isValidVocation(parsed.lastVocation) ? parsed.lastVocation : 'adventurer'),
    promotedVocations: Array.from(
      new Set(
        Array.isArray(parsed.promotedVocations)
          ? (parsed.promotedVocations.filter(
              (v) => v === 'knight' || v === 'sorcerer' || v === 'paladin' || v === 'druid',
            ) as VocationId[])
          : [],
      ),
    ),
    activeBlessings: resolvedBlessings,
    unlockedMaxFloor: Math.max(
      clampFiniteInt(parsed.unlockedMaxFloor, 1, 99, 1),
      (cleanBestiary.abyssal_overlord ?? 0) >= 1 ? 5 : 1,
    ),
    deepestAbyssDepth: Math.max(
      clampFiniteInt(parsed.deepestAbyssDepth, 0, 99, 0),
      (cleanBestiary.abyssal_overlord ?? 0) >= 1 ? 4 : 0,
    ),
    abyssalKeys: Math.max(
      clampFiniteInt(parsed.abyssalKeys, 0, 999, 0),
      parsed.abyssalKeys === undefined && (cleanBestiary.abyssal_overlord ?? 0) >= 1 ? 2 : 0,
    ),
    pinnacleClears: {
      demon_crucible: clampFiniteInt(parsed.pinnacleClears?.demon_crucible, 0, 9999, 0),
      cinder_labyrinth: clampFiniteInt(parsed.pinnacleClears?.cinder_labyrinth, 0, 9999, 0),
    },
    atlasNodes: sanitizeAtlasNodes(parsed.atlasNodes, MAX_ATLAS_POINTS),
    cinderlordDefeated: Boolean(parsed.cinderlordDefeated),
    consecrationKarma: clampFiniteInt(parsed.consecrationKarma, 0, 99999, 0),
    fallenGraves: Array.isArray(parsed.fallenGraves)
      ? parsed.fallenGraves
          .filter(
            (g): g is FallenHeroGrave =>
              Boolean(
                g &&
                  typeof g.id === 'string' &&
                  typeof g.heroName === 'string' &&
                  typeof g.droppedItemId === 'string' &&
                  getItemDef(g.droppedItemId),
              ),
          )
          .slice(0, 16)
          .map((g) => ({
            id: g.id.slice(0, 48),
            heroName: g.heroName.trim().slice(0, 18),
            level: clampFiniteInt(g.level, 1, 200, 1),
            vocationId: isValidVocation(g.vocationId) ? g.vocationId : 'knight',
            floorNumber: clampFiniteInt(g.floorNumber, 1, 4, 1),
            killerId: typeof g.killerId === 'string' && MONSTERS[g.killerId] ? g.killerId : 'cyclops',
            killerName: typeof g.killerName === 'string' ? g.killerName.slice(0, 40) : 'Catacombs',
            droppedItemId: g.droppedItemId,
            goldValue: clampFiniteInt(g.goldValue, 25, 5000, 80),
            createdAt: clampFiniteInt(g.createdAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
          }))
      : [],
    dailyGauntlet: (() => {
      const dg = parsed.dailyGauntlet;
      const validTier = (t: unknown): GauntletTier =>
        t === 'bronze' || t === 'silver' || t === 'gold' ? t : 'none';
      const validDate = (d: unknown): string =>
        typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
      const maxCrown = Date.now() + 24 * 60 * 60 * 1000;
      let savedGhost: HauntedGhostTrail | undefined;
      if (dg?.savedGhost && typeof dg.savedGhost === 'object' && Array.isArray(dg.savedGhost.samples)) {
        const cleanSamples: HauntedGhostTrail['samples'] = [];
        let lastT = -1;
        for (const s of dg.savedGhost.samples.slice(0, 960)) {
          if (!s || typeof s !== 'object') continue;
          const t = clampFiniteFloat(s.t, 0, 600, -1);
          const x = clampFiniteFloat(s.x, 0, 2400, -1);
          const y = clampFiniteFloat(s.y, 0, 2400, -1);
          if (t < 0 || x < 0 || y < 0 || t < lastT) continue;
          lastT = t;
          cleanSamples.push({
            t,
            x,
            y,
            facing:
              s.facing === 'up' || s.facing === 'left' || s.facing === 'right' ? s.facing : 'down',
            floor: clampFiniteInt(s.floor, 1, 8, 1),
          });
        }
        if (cleanSamples.length > 2) {
          savedGhost = {
            id: typeof dg.savedGhost.id === 'string' ? dg.savedGhost.id.slice(0, 48) : 'pb_ghost',
            heroName:
              typeof dg.savedGhost.heroName === 'string'
                ? dg.savedGhost.heroName.slice(0, 18)
                : 'Hero',
            vocationId:
              dg.savedGhost.vocationId === 'sorcerer' ||
              dg.savedGhost.vocationId === 'paladin' ||
              dg.savedGhost.vocationId === 'druid'
                ? dg.savedGhost.vocationId
                : 'knight',
            score: clampFiniteInt(dg.savedGhost.score, 0, 250_000, 0),
            tier: validTier(dg.savedGhost.tier),
            isPersonalBest: Boolean(dg.savedGhost.isPersonalBest),
            ...(dg.savedGhost.diedAt &&
            typeof dg.savedGhost.diedAt === 'object' &&
            Number.isFinite(dg.savedGhost.diedAt.x) &&
            Number.isFinite(dg.savedGhost.diedAt.y)
              ? {
                  diedAt: {
                    x: clampFiniteFloat(dg.savedGhost.diedAt.x, 0, 2400, 0),
                    y: clampFiniteFloat(dg.savedGhost.diedAt.y, 0, 2400, 0),
                    floor: clampFiniteInt(dg.savedGhost.diedAt.floor, 1, 8, 1),
                    killerName:
                      typeof dg.savedGhost.diedAt.killerName === 'string'
                        ? dg.savedGhost.diedAt.killerName.slice(0, 40)
                        : 'Catacombs',
                    t: clampFiniteFloat(dg.savedGhost.diedAt.t, 0, 600, 0),
                  },
                }
              : {}),
            samples: cleanSamples,
          };
        }
      }
      return {
        lastOfficialDate: validDate(dg?.lastOfficialDate),
        officialScore: clampFiniteInt(dg?.officialScore, 0, 999_999, 0),
        bestTodayScore: clampFiniteInt(dg?.bestTodayScore, 0, 999_999, 0),
        claimedTier: validTier(dg?.claimedTier),
        streak: clampFiniteInt(dg?.streak, 0, 9999, 0),
        lastStreakDate: validDate(dg?.lastStreakDate),
        crownExpiresAt: clampFiniteInt(dg?.crownExpiresAt, 0, maxCrown, 0),
        savedGhost,
      };
    })(),
    forge: {
      abyssalDust: Math.min(
        999_999,
        clampFiniteInt(parsed.forge?.abyssalDust, 0, 999_999, 0) + migratedDustBonus,
      ),
      bossEmbers: clampFiniteInt(parsed.forge?.bossEmbers, 0, 99_999, 0),
      chaosOrbs: Math.max(
        clampFiniteInt(parsed.forge?.chaosOrbs, 0, 9999, 0),
        hasVeteranOrbSeed ? 3 : 0,
      ),
      exaltOrbs: Math.max(
        clampFiniteInt(parsed.forge?.exaltOrbs, 0, 9999, 0),
        hasVeteranOrbSeed ? 2 : 0,
      ),
      corruptionOrbs: Math.max(
        clampFiniteInt(parsed.forge?.corruptionOrbs, 0, 9999, 0),
        hasVeteranOrbSeed ? 2 : 0,
      ),
      activeImbuements: resolvedImbuements,
      totalSalvaged: clampFiniteInt(parsed.forge?.totalSalvaged, 0, 999_999, 0),
    },
    claimedWorldOaths: Array.isArray(parsed.claimedWorldOaths)
      ? Array.from(
          new Set(
            parsed.claimedWorldOaths.filter(
              (w): w is string => typeof w === 'string' && /^\d{4}-W\d{2}$/.test(w),
            ),
          ),
        ).slice(0, 52)
      : [],
    mutedPlayers: Array.isArray(parsed.mutedPlayers)
      ? Array.from(
          new Set(
            parsed.mutedPlayers
              .filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
              .map((m) => m.trim().toLowerCase().slice(0, 18)),
          ),
        ).slice(0, 64)
      : [],
    smugglerSeed: clampFiniteInt(parsed.smugglerSeed, 1, 999_999, 1),
    smugglerBoughtKeys: Array.isArray(parsed.smugglerBoughtKeys)
      ? parsed.smugglerBoughtKeys
          .filter((k): k is string => typeof k === 'string')
          .slice(0, 12)
      : [],
    completedContracts: Array.isArray(parsed.completedContracts)
      ? Array.from(
          new Set(
            parsed.completedContracts.filter(
              (id): id is string => typeof id === 'string' && ABYSSAL_CONTRACTS.some((c) => c.id === id),
            ),
          ),
        )
      : [],
  };
}

export function loadDepot(): DepotState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultDepot();
    const parsed = JSON.parse(raw) as Partial<DepotState>;
    return sanitizeDepotObject(parsed);
  } catch {
    return createDefaultDepot();
  }
}

export function saveDepot(depot: DepotState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(depot));
    return true;
  } catch {
    // QuotaExceededError fallback: prune heavy ghost samples & trim history to protect core hero/stash save!
    try {
      const trimmed: DepotState = {
        ...depot,
        runHistory: depot.runHistory.slice(0, 8),
        dailyGauntlet: { ...depot.dailyGauntlet, savedGhost: undefined },
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      return true;
    } catch {
      return false;
    }
  }
}

export function addItemToStash(stash: InventoryStack[], itemId: string, count = 1): InventoryStack[] {
  const safeCount = clampFiniteInt(count, 0, 999, 0);
  if (safeCount <= 0 || !getItemDef(itemId)) return stash.map((s) => ({ ...s }));
  const next = stash.map((s) => ({ ...s }));
  const found = next.find((s) => s.itemId === itemId);
  if (found) found.count = Math.min(999, found.count + safeCount);
  else next.push({ itemId, count: safeCount });
  return next;
}

export function removeItemFromStash(
  stash: InventoryStack[],
  itemId: string,
  count = 1,
): InventoryStack[] {
  const safeCount = clampFiniteInt(count, 0, 999, 0);
  if (safeCount <= 0) return stash.map((s) => ({ ...s }));
  const next = stash.map((s) => ({ ...s }));
  const idx = next.findIndex((s) => s.itemId === itemId);
  if (idx === -1) return next;
  next[idx]!.count -= safeCount;
  if (next[idx]!.count <= 0) next.splice(idx, 1);
  return next;
}

const STARTER_ITEM_IDS = new Set([
  'short_sword',
  'wooden_buckler',
  'leather_tunic',
  'spike_sword',
  'dwarven_shield',
  'plate_armor',
  'wand_of_vortex',
  'spellbook_enlightenment',
  'spirit_cloak',
  'hunting_spear',
  'ranger_jerkin',
  'hailstorm_rod',
  'mossbound_robe',
]);

export function applyCharacterVocationChoice(
  depot: DepotState,
  characterId: string,
  chosen: ChosenVocationId,
): DepotState {
  const characters = depot.characters.map((c) => {
    if (c.id !== characterId) return c;
    return {
      ...c,
      vocationId: chosen,
      level: Math.max(8, c.level),
      meleeSkill: chosen === 'knight' ? Math.max(22, c.meleeSkill) : c.meleeSkill,
      distanceSkill: chosen === 'paladin' ? Math.max(24, c.distanceSkill) : c.distanceSkill,
      magicLevel: chosen === 'sorcerer' || chosen === 'druid' ? Math.max(15, c.magicLevel) : Math.max(6, c.magicLevel),
      shieldingSkill: chosen === 'knight' ? Math.max(22, c.shieldingSkill) : c.shieldingSkill,
    };
  });
  const next: DepotState = {
    ...depot,
    characters,
    lastVocation: chosen,
  };
  saveDepot(next);
  return next;
}

/**
 * Banks extracted (or Amulet-of-Loss / Blessing-of-Preservation protected) equipment,
 * backpack items, gold, AND persistent character Level/XP back into the Depot.
 * On Hardcore death, applies classic Tibia 10% current-level XP penalty (never de-leveling!).
 */
export function bankRunLootToDepot(
  depot: DepotState,
  goldEarned: number,
  equipment: Partial<Record<EquipmentSlot, string>>,
  backpack: InventoryStack[],
  summary: RunSummary,
  saveItems: boolean,
  options?: {
    died?: boolean;
    preservationActive?: boolean;
    runBestiaryKills?: Record<string, number>;
    runDiscoveredRelics?: string[];
    consecratedCount?: number;
    bossEmbersEarned?: number;
    abyssalKeysEarned?: number;
    pinnacleCleared?: PinnacleMode;
    orbsEarned?: Partial<Record<CraftingOrbId, number>>;
    equippedInstances?: Partial<Record<EquipmentSlot, GearInstance>>;
    gearBackpack?: GearInstance[];
    heroName?: string;
    characterProgress?: {
      vocationId: VocationId;
      level: number;
      xp: number;
      xpToNext: number;
      meleeSkill: number;
      distanceSkill: number;
      shieldingSkill: number;
      magicLevel: number;
    };
  },
): DepotState {
  let stash = depot.stash.map((s) => ({ ...s }));
  const gearStash: GearInstance[] = (depot.gearStash ?? []).map((g) => ({
    ...g,
    affixes: g.affixes.map((a) => ({ ...a })),
  }));
  const pushGear = (inst: GearInstance) => {
    if (gearStash.length >= 300) return;
    if (gearStash.some((g) => g.uid === inst.uid)) {
      gearStash.push({ ...inst, uid: `${inst.uid}_${gearStash.length}` });
    } else {
      gearStash.push(inst);
    }
  };
  const fallbackIlvl = Math.max(2, summary.floorNumber * 2);
  const usingRolledGear = Boolean(options?.equippedInstances || options?.gearBackpack);
  let gold = depot.gold;
  const died = options?.died ?? !saveItems;
  const preservation = Boolean(options?.preservationActive);

  // Merge Bestiary Kills & Discovered Relics permanently even on Hardcore death!
  const bestiaryKills: Record<string, number> = { ...depot.bestiaryKills };
  if (options?.runBestiaryKills) {
    for (const [mid, count] of Object.entries(options.runBestiaryKills)) {
      if (count > 0) bestiaryKills[mid] = (bestiaryKills[mid] ?? 0) + count;
    }
  }
  const relicSet = new Set<string>(depot.discoveredRelics);
  if (options?.runDiscoveredRelics) {
    for (const rid of options.runDiscoveredRelics) relicSet.add(rid);
  }
  for (const itemId of Object.values(equipment)) {
    if (itemId && !STARTER_ITEM_IDS.has(itemId)) relicSet.add(itemId);
  }

  const safeGoldEarned = clampFiniteInt(goldEarned, 0, 9_999_999, 0);
  if (!died) {
    // Extracted alive: bank all unbanked gold, equipped relics, rolled GearInstances, and supplies!
    gold = Math.min(9_999_999, gold + safeGoldEarned);
    for (const [slot, itemId] of Object.entries(equipment) as Array<[EquipmentSlot, string | undefined]>) {
      if (!itemId || STARTER_ITEM_IDS.has(itemId)) continue;
      const inst = options?.equippedInstances?.[slot];
      if (inst) {
        pushGear(inst);
      } else {
        pushGear(rollGearInstance(itemId, fallbackIlvl));
        if (!usingRolledGear) stash = addItemToStash(stash, itemId, 1);
      }
    }
    if (options?.gearBackpack) {
      for (const g of options.gearBackpack) {
        if (!STARTER_ITEM_IDS.has(g.itemId)) pushGear(g);
      }
    }
    for (const stack of backpack) {
      if (stack.count <= 0) continue;
      const def = getItemDef(stack.itemId);
      if (def?.category === 'equipment') {
        if (!usingRolledGear) {
          stash = addItemToStash(stash, stack.itemId, stack.count);
          for (let k = 0; k < stack.count; k++) pushGear(rollGearInstance(stack.itemId, fallbackIlvl));
        }
      } else {
        stash = addItemToStash(stash, stack.itemId, stack.count);
      }
    }
  } else if (saveItems) {
    // Amulet of Loss (Milestone 6.0A Hardcore Stakes): rescues EQUIPPED gear ONLY — never backpack loot or unbanked gold!
    for (const [slot, itemId] of Object.entries(equipment) as Array<[EquipmentSlot, string | undefined]>) {
      if (!itemId || STARTER_ITEM_IDS.has(itemId)) continue;
      const inst = options?.equippedInstances?.[slot];
      if (inst) {
        pushGear(inst);
      } else {
        pushGear(rollGearInstance(itemId, fallbackIlvl));
        if (!usingRolledGear) stash = addItemToStash(stash, itemId, 1);
      }
    }
    if (preservation) {
      gold = Math.min(9_999_999, gold + Math.floor(safeGoldEarned * 0.5));
    }
  } else if (preservation) {
    gold = Math.min(9_999_999, gold + Math.floor(safeGoldEarned * 0.5));
    const wep = equipment.weapon;
    if (wep && !STARTER_ITEM_IDS.has(wep)) {
      const wepInst = options?.equippedInstances?.weapon;
      if (wepInst) {
        pushGear(wepInst);
      } else {
        pushGear(rollGearInstance(wep, fallbackIlvl));
        if (!usingRolledGear) stash = addItemToStash(stash, wep, 1);
      }
    }
  }

  // Persist active character's Level, XP (with 10% current-level XP penalty on Hardcore death, never de-leveling!),
  // Skills, AND character-bound Blessings/Imbuements with Tiered Hardcore Insurance:
  // - Extracted: all Imbuements + Soul-Anchor stay intact.
  // - Died with AoL (saveItems=true): Tier I Imbuements survive automatically; Tier II–III survive if Soul-Anchor
  //   is active (consuming the Soul-Anchor), otherwise Tier II–III shatter!
  // - Unprotected death (saveItems=false): all Imbuements & Blessings shatter!
  const prevForge = depot.forge ?? createDefaultForgeState();
  const activeChar = getActiveCharacter(depot);
  const currentActiveImbuements = activeChar?.activeImbuements ?? prevForge.activeImbuements;
  const currentActiveBlessings = activeChar?.activeBlessings ?? depot.activeBlessings;
  let nextSoulAnchor = Boolean(activeChar?.soulAnchorActive);
  let nextActiveImbuements: Partial<Record<ImbuementSlot, ActiveImbuement>> = {};
  if (!died) {
    nextActiveImbuements = { ...currentActiveImbuements };
  } else if (saveItems) {
    let usedAnchor = false;
    for (const slot of ['weapon', 'armor', 'offhand'] as const) {
      const imb = currentActiveImbuements[slot];
      if (!imb) continue;
      if (imb.tier === 1) {
        nextActiveImbuements[slot] = imb;
      } else if (nextSoulAnchor) {
        nextActiveImbuements[slot] = imb;
        usedAnchor = true;
      }
    }
    if (usedAnchor) nextSoulAnchor = false;
  }
  const nextActiveBlessings = died ? [] : [...currentActiveBlessings];

  let characters = depot.characters;
  if (depot.activeCharacterId) {
    const cp = options?.characterProgress;
    // Classic Tibia Hardcore Stakes (M6.0A): 10% XP setback on death — fully prevented by holding any Priestess Lyssa Blessing!
    const hasBlessingProtection = currentActiveBlessings.length > 0;
    const xpPenalty = cp && died && !hasBlessingProtection ? Math.round(cp.xpToNext * 0.1) : 0;
    const savedXp = cp ? Math.max(0, Math.floor(cp.xp - xpPenalty)) : 0;
    characters = depot.characters.map((c) =>
      c.id === depot.activeCharacterId
        ? {
            ...c,
            ...(cp
              ? {
                  vocationId: cp.vocationId,
                  level: Math.max(c.level, cp.level),
                  xp: savedXp,
                  meleeSkill: Math.max(c.meleeSkill, Number(cp.meleeSkill.toFixed(1))),
                  distanceSkill: Math.max(c.distanceSkill, Number(cp.distanceSkill.toFixed(1))),
                  shieldingSkill: Math.max(c.shieldingSkill, Number(cp.shieldingSkill.toFixed(1))),
                  magicLevel: Math.max(c.magicLevel, Number(cp.magicLevel.toFixed(1))),
                }
              : {}),
            activeBlessings: nextActiveBlessings,
            activeImbuements: nextActiveImbuements,
            soulAnchorActive: nextSoulAnchor,
          }
        : c,
    );
  }

  const unlockedMaxFloor = Math.max(
    depot.unlockedMaxFloor,
    summary.bossDefeated ? Math.min(99, summary.floorNumber + 1) : Math.min(99, summary.floorNumber),
  );
  const deepestAbyssDepth = Math.max(
    depot.deepestAbyssDepth ?? 0,
    summary.bossDefeated && summary.floorNumber >= 4 ? summary.floorNumber : 0,
  );
  const keysEarned = Math.max(0, Math.floor(options?.abyssalKeysEarned ?? 0));
  const abyssalKeys = Math.min(999, (depot.abyssalKeys ?? 0) + keysEarned);
  const prevPinnacle = depot.pinnacleClears ?? { demon_crucible: 0, cinder_labyrinth: 0 };
  const pinnacleClears: Record<PinnacleMode, number> = {
    demon_crucible: prevPinnacle.demon_crucible + (options?.pinnacleCleared === 'demon_crucible' ? 1 : 0),
    cinder_labyrinth: prevPinnacle.cinder_labyrinth + (options?.pinnacleCleared === 'cinder_labyrinth' ? 1 : 0),
  };
  const cinderlordDefeated = depot.cinderlordDefeated || summary.bossDefeated;
  const consecrationKarma = Math.min(
    99999,
    depot.consecrationKarma + Math.max(0, Math.floor(options?.consecratedCount ?? 0)),
  );
  const embersGained = Math.max(0, Math.floor(options?.bossEmbersEarned ?? 0));
  const chaosGained = !died ? Math.max(0, Math.floor(options?.orbsEarned?.chaos_orb ?? 0)) : 0;
  const exaltGained = !died ? Math.max(0, Math.floor(options?.orbsEarned?.exalt_orb ?? 0)) : 0;
  const corruptGained = !died ? Math.max(0, Math.floor(options?.orbsEarned?.corruption_orb ?? 0)) : 0;
  const nextForge: ForgeState = {
    abyssalDust: prevForge.abyssalDust,
    bossEmbers: Math.min(99_999, prevForge.bossEmbers + embersGained),
    chaosOrbs: Math.min(9999, (prevForge.chaosOrbs ?? 0) + chaosGained),
    exaltOrbs: Math.min(9999, (prevForge.exaltOrbs ?? 0) + exaltGained),
    corruptionOrbs: Math.min(9999, (prevForge.corruptionOrbs ?? 0) + corruptGained),
    activeImbuements: nextActiveImbuements,
    totalSalvaged: prevForge.totalSalvaged,
  };

  // Record unprotected hardcore death as a Fallen Hero Grave for future runs!
  let fallenGraves = depot.fallenGraves;
  if (died && !saveItems) {
    const chaseEquipped = Object.values(equipment).filter(
      (id): id is string => Boolean(id && !STARTER_ITEM_IDS.has(id) && getItemDef(id)),
    );
    const chaseBag = backpack
      .map((s) => s.itemId)
      .filter((id) => !STARTER_ITEM_IDS.has(id) && getItemDef(id)?.category === 'equipment');
    const droppedItemId =
      chaseEquipped[0] ??
      chaseBag[0] ??
      (summary.floorNumber >= 3 ? 'fire_sword' : summary.floorNumber === 2 ? 'vampire_shield' : 'serpent_sword');
    const grave: FallenHeroGrave = {
      id: `grave_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      heroName: (options?.heroName || depot.heroName || 'Adventurer').trim().slice(0, 18),
      level: summary.level,
      vocationId: summary.vocationId,
      floorNumber: Math.max(1, Math.min(4, summary.floorNumber)),
      killerId: resolveKillerMonsterId(summary.killerName || 'Cyclops', summary.floorNumber),
      killerName: (summary.killerName || 'the Catacombs').slice(0, 40),
      droppedItemId,
      goldValue: Math.max(60, Math.min(1200, Math.round(goldEarned * 0.6) + 60)),
      createdAt: Date.now(),
    };
    fallenGraves = [grave, ...depot.fallenGraves].slice(0, 12);
  }

  const next: DepotState = {
    ...depot,
    gold,
    stash,
    gearStash,
    bestiaryKills,
    discoveredRelics: Array.from(relicSet),
    characters,
    lastVocation: options?.characterProgress?.vocationId ?? summary.vocationId,
    activeBlessings: nextActiveBlessings,
    unlockedMaxFloor,
    deepestAbyssDepth,
    abyssalKeys,
    pinnacleClears,
    cinderlordDefeated,
    consecrationKarma,
    fallenGraves,
    forge: nextForge,
    runHistory: [summary, ...depot.runHistory].slice(0, 20),
    smugglerSeed: !died ? depot.smugglerSeed + 1 : depot.smugglerSeed,
    smugglerBoughtKeys: !died ? [] : depot.smugglerBoughtKeys,
  };
  saveDepot(next);
  return next;
}

export function hasActiveGauntletCrown(depot: DepotState, nowMs = Date.now()): boolean {
  return (depot.dailyGauntlet?.crownExpiresAt ?? 0) > nowMs;
}

/**
 * Records a completed Daily Sunken Gauntlet attempt (Official or Practice):
 * - Zero Vault gear/blessings are ever lost or deducted!
 * - Official 1st attempt of the UTC day locks `officialScore`, increments `streak`,
 *   awards Bronze/Silver/Gold Vault Gold Bounty (+150/+350/+650 gp), and grants the
 *   gleaming 24h Golden Gauntlet Crown Aura when reaching Gold Tier (or holding #1).
 * - Practice runs never overwrite Official score, never risk Depot gear, and update
 *   `savedGhost` + `bestTodayScore` so you can race your own PB Ghost!
 */
export function recordDailyGauntletResult(
  depot: DepotState,
  result: {
    dateKey?: string;
    isOfficial: boolean;
    score: number;
    tier: GauntletTier;
    isLeaderRankOne?: boolean;
    ghost?: HauntedGhostTrail;
    nowMs?: number;
  },
): {
  nextDepot: DepotState;
  bountyAwarded: number;
  earnedCrown: boolean;
  streakBonus?: { dust: number; embers: number; relicId?: string };
} {
  const dateKey = result.dateKey ?? getUtcDateKey();
  const nowMs = result.nowMs ?? Date.now();
  const prev = depot.dailyGauntlet;
  // Require strict forward calendar date to prevent clock-rollback bounty re-claims!
  const isNewDay = prev.lastOfficialDate === '' || dateKey > prev.lastOfficialDate;

  const prevClaimedTier: GauntletTier = isNewDay ? 'none' : prev.claimedTier;
  const prevBestToday = isNewDay ? 0 : prev.bestTodayScore;

  let bountyAwarded = 0;
  let claimedTier: GauntletTier = prevClaimedTier;
  let streak = prev.streak;
  let lastStreakDate = prev.lastStreakDate;
  let officialScore = isNewDay ? 0 : prev.officialScore;
  let lastOfficialDate = prev.lastOfficialDate;
  let crownExpiresAt = prev.crownExpiresAt;
  let earnedCrown = false;
  let streakBonus: { dust: number; embers: number; relicId?: string } | undefined;
  let nextStash = depot.stash;
  let nextDiscovered = depot.discoveredRelics;
  const prevForge = depot.forge ?? createDefaultForgeState();
  let nextDust = prevForge.abyssalDust;
  let nextEmbers = prevForge.bossEmbers;

  if (result.isOfficial && isNewDay) {
    lastOfficialDate = dateKey;
    officialScore = result.score;
    const yesterday = getPreviousUtcDateKey(dateKey);
    if (prev.lastStreakDate === yesterday) {
      streak = prev.streak + 1;
    } else if (prev.lastStreakDate !== dateKey) {
      streak = 1;
    }
    lastStreakDate = dateKey;

    bountyAwarded = getBountyDelta(prevClaimedTier, result.tier);
    if (bountyAwarded > 0) {
      claimedTier = result.tier;
    }
    if (result.tier === 'gold' || result.isLeaderRankOne) {
      crownExpiresAt = Math.max(crownExpiresAt, nowMs + 24 * 60 * 60 * 1000);
      earnedCrown = true;
    }

    // Milestone 5.0B Daily Streak Escalation (Day 3 / Day 5 / Day 7+)
    if (streak === 3) {
      nextDust = Math.min(999_999, nextDust + 35);
      streakBonus = { dust: 35, embers: 0 };
    } else if (streak === 5) {
      nextEmbers = Math.min(99_999, nextEmbers + 1);
      streakBonus = { dust: 0, embers: 1 };
    } else if (streak >= 7 && streak % 7 === 0) {
      nextDust = Math.min(999_999, nextDust + 120);
      const unowned = getUnownedCodexRelics(depot.discoveredRelics);
      const grantedRelic = unowned[0];
      if (grantedRelic) {
        nextStash = addItemToStash(nextStash, grantedRelic, 1);
        nextDiscovered = Array.from(new Set([...nextDiscovered, grantedRelic]));
      }
      streakBonus = { dust: 120, embers: 0, ...(grantedRelic ? { relicId: grantedRelic } : {}) };
    }
  } else if (!result.isOfficial && prev.lastOfficialDate === dateKey) {
    // Practice runs can upgrade today's Vault Gold Bounty delta (Bronze->Silver->Gold),
    // while Official Run #1 remains strictly authoritative for Leaderboard Rank & 24h Crown!
    bountyAwarded = getBountyDelta(prevClaimedTier, result.tier);
    if (bountyAwarded > 0) {
      claimedTier = result.tier;
    }
  }

  const nextDepot: DepotState = {
    ...depot,
    gold: Math.min(9_999_999, depot.gold + bountyAwarded),
    stash: nextStash,
    discoveredRelics: nextDiscovered,
    forge: {
      ...prevForge,
      abyssalDust: nextDust,
      bossEmbers: nextEmbers,
    },
    dailyGauntlet: {
      lastOfficialDate,
      officialScore,
      bestTodayScore: Math.max(prevBestToday, result.score),
      claimedTier,
      streak,
      lastStreakDate,
      crownExpiresAt,
      savedGhost: result.ghost ?? (isNewDay ? undefined : prev.savedGhost),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, bountyAwarded, earnedCrown, streakBonus };
}

export function salvageEquipmentFromVault(
  depot: DepotState,
  itemId: string,
  count = 1,
): { nextDepot: DepotState; salvaged: number; dustGained: number } {
  const requested = clampFiniteInt(count, 0, 999, 0);
  if (!isSalvageableEquipment(itemId) || requested <= 0) {
    return { nextDepot: depot, salvaged: 0, dustGained: 0 };
  }
  const available = depot.stash.find((s) => s.itemId === itemId)?.count ?? 0;
  const salvaged = Math.min(available, requested);
  if (salvaged <= 0) return { nextDepot: depot, salvaged: 0, dustGained: 0 };

  const dustGained = salvaged * getSalvageDustValue(itemId);
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    stash: removeItemFromStash(depot.stash, itemId, salvaged),
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + dustGained),
      totalSalvaged: Math.min(999_999, prevForge.totalSalvaged + salvaged),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, salvaged, dustGained };
}

export function salvageDuplicateEquipment(
  depot: DepotState,
  sourceStash?: InventoryStack[],
): { nextDepot: DepotState; salvaged: number; dustGained: number } {
  const plan = computeDuplicateSalvagePlan(sourceStash ?? depot.stash);
  if (plan.totalItems <= 0) {
    return { nextDepot: depot, salvaged: 0, dustGained: 0 };
  }
  let stash = depot.stash.map((s) => ({ ...s }));
  for (const entry of plan.duplicates) {
    stash = removeItemFromStash(stash, entry.itemId, entry.salvageCount);
  }
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    stash,
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + plan.totalDust),
      totalSalvaged: Math.min(999_999, prevForge.totalSalvaged + plan.totalItems),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, salvaged: plan.totalItems, dustGained: plan.totalDust };
}

export function craftForgeImbuement(
  depot: DepotState,
  id: ImbuementId,
  tier: ImbuementTier,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  if (!isValidImbuementId(id) || !isValidImbuementTier(tier)) {
    return { nextDepot: depot, ok: false, reason: 'Invalid imbuement' };
  }
  const def = IMBUEMENTS[id];
  const cost = IMBUEMENT_TIER_COSTS[tier];
  const prevForge = depot.forge ?? createDefaultForgeState();
  const existing = prevForge.activeImbuements[def.slot];
  if (existing && existing.id === id && existing.tier >= tier) {
    return {
      nextDepot: depot,
      ok: false,
      reason:
        existing.tier === tier
          ? 'Already imbued at this tier'
          : `Already active at higher Tier ${IMBUEMENT_TIER_COSTS[existing.tier].roman}`,
    };
  }
  const safeUnlocked = clampFiniteInt(depot.unlockedMaxFloor, 1, 99, 1);
  if (safeUnlocked < cost.minUnlockedFloor) {
    return {
      nextDepot: depot,
      ok: false,
      reason: `Unlock Floor -${cost.minUnlockedFloor} to forge Tier ${cost.roman}`,
    };
  }
  if (depot.gold < cost.gold) {
    return { nextDepot: depot, ok: false, reason: `Needs ${cost.gold} gp` };
  }
  if (prevForge.abyssalDust < cost.dust) {
    return { nextDepot: depot, ok: false, reason: `Needs ${cost.dust} Abyssal Dust` };
  }
  if (prevForge.bossEmbers < cost.embers) {
    return { nextDepot: depot, ok: false, reason: `Needs ${cost.embers} Boss Ember${cost.embers > 1 ? 's' : ''}` };
  }

  const nextActiveImbuements: Partial<Record<ImbuementSlot, ActiveImbuement>> = {
    ...(getActiveCharacter(depot)?.activeImbuements ?? prevForge.activeImbuements),
    [def.slot]: { id, tier },
  };
  const nextCharacters = depot.characters.map((c) =>
    c.id === depot.activeCharacterId ? { ...c, activeImbuements: nextActiveImbuements } : c,
  );

  const nextDepot: DepotState = {
    ...depot,
    gold: depot.gold - cost.gold,
    characters: nextCharacters,
    forge: {
      ...prevForge,
      abyssalDust: prevForge.abyssalDust - cost.dust,
      bossEmbers: prevForge.bossEmbers - cost.embers,
      activeImbuements: nextActiveImbuements,
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

/** Permanent Blessing discount from Consecration Karma: 5% per 5 Karma, capped at 25% */
export function getKarmaBlessingDiscountPct(karma: number): number {
  return Math.min(25, Math.floor(Math.max(0, karma) / 5) * 5);
}

/** Spend 3 Consecration Karma at Priestess Lyssa for +1 in-run Sanctified Reroll Token */
export function buyKarmaRerollToken(
  depot: DepotState,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const active = getActiveCharacter(depot);
  if (!active) return { nextDepot: depot, ok: false, reason: 'No active hero' };
  if (depot.consecrationKarma < KARMA_REROLL_TOKEN_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${KARMA_REROLL_TOKEN_COST} Consecration Karma` };
  }
  if ((active.rerollTokens ?? 0) >= 10) {
    return { nextDepot: depot, ok: false, reason: 'Maximum 10 Sanctified Reroll Tokens carried' };
  }
  const nextDepot: DepotState = {
    ...depot,
    consecrationKarma: depot.consecrationKarma - KARMA_REROLL_TOKEN_COST,
    characters: depot.characters.map((c) =>
      c.id === active.id ? { ...c, rerollTokens: Math.min(10, (c.rerollTokens ?? 0) + 1) } : c,
    ),
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function consumeCharacterRerollToken(depot: DepotState, characterId: string): DepotState {
  const nextDepot: DepotState = {
    ...depot,
    characters: depot.characters.map((c) =>
      c.id === characterId ? { ...c, rerollTokens: Math.max(0, (c.rerollTokens ?? 0) - 1) } : c,
    ),
  };
  saveDepot(nextDepot);
  return nextDepot;
}

/** Forge a one-time Soul-Anchor at Blacksmith Vorak (1 Boss Ember + 40 Dust) protecting Tier II–III Imbuements on death */
export function forgeSoulAnchor(
  depot: DepotState,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const active = getActiveCharacter(depot);
  if (!active) return { nextDepot: depot, ok: false, reason: 'No active hero' };
  if (active.soulAnchorActive) {
    return { nextDepot: depot, ok: false, reason: 'Soul-Anchor already bound to this hero' };
  }
  const prevForge = depot.forge ?? createDefaultForgeState();
  if (prevForge.bossEmbers < SOUL_ANCHOR_EMBER_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${SOUL_ANCHOR_EMBER_COST} Boss Ember` };
  }
  if (prevForge.abyssalDust < SOUL_ANCHOR_DUST_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${SOUL_ANCHOR_DUST_COST} Abyssal Dust` };
  }
  const nextDepot: DepotState = {
    ...depot,
    characters: depot.characters.map((c) =>
      c.id === active.id ? { ...c, soulAnchorActive: true } : c,
    ),
    forge: {
      ...prevForge,
      bossEmbers: prevForge.bossEmbers - SOUL_ANCHOR_EMBER_COST,
      abyssalDust: prevForge.abyssalDust - SOUL_ANCHOR_DUST_COST,
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function setCharacterMasteryChoice(
  depot: DepotState,
  characterId: string,
  tier: MasteryTierLevel,
  masteryId: string,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const hero = depot.characters.find((c) => c.id === characterId);
  if (!hero) return { nextDepot: depot, ok: false, reason: 'Hero not found' };
  const def = MASTERY_BY_ID[masteryId];
  if (!def || def.vocationId !== hero.vocationId || def.tier !== tier) {
    return { nextDepot: depot, ok: false, reason: 'Mastery does not match vocation/tier' };
  }
  if (hero.level < tier) {
    return { nextDepot: depot, ok: false, reason: `Requires Level ${tier}` };
  }
  const nextDepot: DepotState = {
    ...depot,
    characters: depot.characters.map((c) =>
      c.id === characterId ? { ...c, masteries: { ...c.masteries, [tier]: masteryId } } : c,
    ),
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function buySmugglerItem(
  depot: DepotState,
  itemId: string,
  price: number,
  slotKey: string,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  if (!getItemDef(itemId)) return { nextDepot: depot, ok: false, reason: 'Unknown relic' };
  if (depot.smugglerBoughtKeys.includes(slotKey)) {
    return { nextDepot: depot, ok: false, reason: 'Already purchased this rotation' };
  }
  if (depot.gold < price) return { nextDepot: depot, ok: false, reason: `Needs ${price} gp` };
  const def = getItemDef(itemId)!;
  const nextGear =
    def.category === 'equipment'
      ? [...(depot.gearStash ?? []), rollGearInstance(itemId, Math.max(4, depot.unlockedMaxFloor * 2))]
      : (depot.gearStash ?? []);
  const nextDepot: DepotState = {
    ...depot,
    gold: depot.gold - price,
    stash: def.category === 'equipment' ? depot.stash : addItemToStash(depot.stash, itemId, 1),
    gearStash: nextGear,
    discoveredRelics: Array.from(new Set([...depot.discoveredRelics, itemId])),
    smugglerBoughtKeys: [...depot.smugglerBoughtKeys, slotKey],
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function rerollSmugglerStock(
  depot: DepotState,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  if (depot.gold < SMUGGLER_REROLL_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${SMUGGLER_REROLL_COST} gp` };
  }
  const nextDepot: DepotState = {
    ...depot,
    gold: depot.gold - SMUGGLER_REROLL_COST,
    smugglerSeed: depot.smugglerSeed + 1,
    smugglerBoughtKeys: [],
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function craftUnownedCodexRelic(
  depot: DepotState,
): { nextDepot: DepotState; ok: boolean; itemId?: string; reason?: string } {
  const unowned = getUnownedCodexRelics(depot.discoveredRelics);
  if (unowned.length === 0) {
    return { nextDepot: depot, ok: false, reason: 'All Codex relics already discovered!' };
  }
  if (depot.gold < CODEX_CRAFT_GOLD_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${CODEX_CRAFT_GOLD_COST} gp` };
  }
  const prevForge = depot.forge ?? createDefaultForgeState();
  if (prevForge.abyssalDust < CODEX_CRAFT_DUST_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${CODEX_CRAFT_DUST_COST} Abyssal Dust` };
  }
  const picked = unowned[(depot.smugglerSeed + depot.discoveredRelics.length) % unowned.length]!;
  const pickedDef = getItemDef(picked);
  const nextGear =
    pickedDef?.category === 'equipment'
      ? [...(depot.gearStash ?? []), rollGearInstance(picked, Math.max(6, depot.unlockedMaxFloor * 2))]
      : (depot.gearStash ?? []);
  const nextDepot: DepotState = {
    ...depot,
    gold: depot.gold - CODEX_CRAFT_GOLD_COST,
    stash: pickedDef?.category === 'equipment' ? depot.stash : addItemToStash(depot.stash, picked, 1),
    gearStash: nextGear,
    discoveredRelics: [...depot.discoveredRelics, picked],
    forge: {
      ...prevForge,
      abyssalDust: prevForge.abyssalDust - CODEX_CRAFT_DUST_COST,
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true, itemId: picked };
}

export function claimAbyssalContract(
  depot: DepotState,
  contractId: string,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const def = ABYSSAL_CONTRACTS.find((c) => c.id === contractId);
  if (!def) return { nextDepot: depot, ok: false, reason: 'Unknown contract' };
  if (depot.completedContracts.includes(contractId)) {
    return { nextDepot: depot, ok: false, reason: 'Contract already claimed' };
  }
  const progress = def.checkProgress(depot.bestiaryKills, depot.runHistory.length, depot.consecrationKarma);
  if (progress < def.targetCount) {
    return { nextDepot: depot, ok: false, reason: `Progress ${progress}/${def.targetCount}` };
  }
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    gold: Math.min(9_999_999, depot.gold + def.rewardGold),
    completedContracts: [...depot.completedContracts, contractId],
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + def.rewardDust),
      bossEmbers: Math.min(99_999, prevForge.bossEmbers + def.rewardEmbers),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

const RECOVERY_RUNE_PREFIX = 'ASHGATE-RUNE-V2:';

function computeRuneChecksum(str: string): string {
  let h1 = 0x811c9dc5 >>> 0;
  let h2 = 0x01000193 >>> 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function encodeUtf8Base64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function decodeUtf8Base64Url(b64url: string): string {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Encodes a portable, checksummed Hero Recovery Rune string containing all characters
 * (including server `nameToken`s), Iron Vault stash, gold, Forge, Bestiary, and Karma.
 * Strips heavy ghost sample arrays to keep the rune compact and copyable.
 */
export function encodeRecoveryRune(depot: DepotState): string {
  const compact: DepotState = {
    ...depot,
    runHistory: depot.runHistory.slice(0, 10),
    dailyGauntlet: {
      ...depot.dailyGauntlet,
      savedGhost: undefined,
    },
  };
  const json = JSON.stringify(compact);
  const b64 = encodeUtf8Base64Url(json);
  const checksum = computeRuneChecksum(b64);
  return `${RECOVERY_RUNE_PREFIX}${checksum}.${b64}`;
}

/**
 * Validates integrity checksum & whitelists all items/bounds before restoring a Hero Recovery Rune.
 */
export function decodeRecoveryRune(
  rawCode: string,
): { ok: true; depot: DepotState } | { ok: false; reason: string } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(RECOVERY_RUNE_PREFIX)) {
    return { ok: false, reason: 'Invalid Recovery Rune prefix (expected ASHGATE-RUNE-V2:).' };
  }
  const body = trimmed.slice(RECOVERY_RUNE_PREFIX.length);
  const dot = body.indexOf('.');
  if (dot !== 16) {
    return { ok: false, reason: 'Malformed Recovery Rune header.' };
  }
  const givenSum = body.slice(0, dot).toLowerCase();
  const b64 = body.slice(dot + 1);
  if (!b64 || computeRuneChecksum(b64) !== givenSum) {
    return { ok: false, reason: 'Recovery Rune checksum mismatch — rune was truncated or altered.' };
  }
  try {
    const parsed = JSON.parse(decodeUtf8Base64Url(b64)) as Partial<DepotState>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, reason: 'Corrupted Recovery Rune payload.' };
    }
    return { ok: true, depot: sanitizeDepotObject(parsed) };
  } catch {
    return { ok: false, reason: 'Failed to decode Recovery Rune data.' };
  }
}

/**
 * Spends Abyssal Seal Keys to unlock a Pinnacle Quest Portal (The Demon Crucible or The Cinder Labyrinth).
 */
export function spendAbyssalKeys(
  depot: DepotState,
  keyCost: number,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const held = depot.abyssalKeys ?? 0;
  if (held < keyCost) {
    return {
      nextDepot: depot,
      ok: false,
      reason: `Requires ${keyCost} Abyssal Seal Key${keyCost > 1 ? 's' : ''} (slay Floor -4, Endless, Terrorized, or Sealed Bosses).`,
    };
  }
  const nextDepot: DepotState = {
    ...depot,
    abyssalKeys: Math.max(0, held - keyCost),
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

// ── Milestone 7.0A: Rolled Gear Vault & 3-Orb Hardcore Crafting Bench Actions ──

export function toggleGearFavorite(depot: DepotState, uid: string): DepotState {
  const nextDepot: DepotState = {
    ...depot,
    gearStash: (depot.gearStash ?? []).map((g) =>
      g.uid === uid ? { ...g, favorite: !g.favorite } : g,
    ),
  };
  saveDepot(nextDepot);
  return nextDepot;
}

export function sellGearInstance(
  depot: DepotState,
  uid: string,
): { nextDepot: DepotState; ok: boolean; goldGained: number; reason?: string } {
  const target = (depot.gearStash ?? []).find((g) => g.uid === uid);
  if (!target) return { nextDepot: depot, ok: false, goldGained: 0, reason: 'Item not found in Vault.' };
  if (target.favorite) {
    return { nextDepot: depot, ok: false, goldGained: 0, reason: 'Unstar this favorite item before selling.' };
  }
  const def = getItemDef(target.itemId);
  const value = Math.max(0, (def?.sellValue ?? 0) + target.affixes.length * 10);
  const nextDepot: DepotState = {
    ...depot,
    gold: Math.min(9_999_999, depot.gold + value),
    gearStash: (depot.gearStash ?? []).filter((g) => g.uid !== uid),
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true, goldGained: value };
}

export function salvageGearInstance(
  depot: DepotState,
  uid: string,
): { nextDepot: DepotState; ok: boolean; dustGained: number; reason?: string } {
  const target = (depot.gearStash ?? []).find((g) => g.uid === uid);
  if (!target) return { nextDepot: depot, ok: false, dustGained: 0, reason: 'Item not found in Vault.' };
  if (target.favorite) {
    return { nextDepot: depot, ok: false, dustGained: 0, reason: 'Unstar this favorite item before salvaging.' };
  }
  if (!isSalvageableEquipment(target.itemId)) {
    return { nextDepot: depot, ok: false, dustGained: 0, reason: 'This item cannot be salvaged.' };
  }
  const dust = getSalvageDustValue(target.itemId) + target.affixes.reduce((s, a) => s + a.tier * 2, 0);
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    gearStash: (depot.gearStash ?? []).filter((g) => g.uid !== uid),
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + dust),
      totalSalvaged: Math.min(999_999, prevForge.totalSalvaged + 1),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true, dustGained: dust };
}

export function bulkSellCommonUncommonGear(
  depot: DepotState,
  excludedUids?: ReadonlySet<string>,
): { nextDepot: DepotState; sold: number; goldGained: number } {
  let sold = 0;
  let goldGained = 0;
  const kept: GearInstance[] = [];
  for (const g of depot.gearStash ?? []) {
    const def = getItemDef(g.itemId);
    const eligible =
      !g.favorite &&
      !g.corruptedImplicit &&
      !excludedUids?.has(g.uid) &&
      def &&
      (def.rarity === 'common' || def.rarity === 'uncommon') &&
      def.id !== 'amulet_of_loss';
    if (eligible) {
      sold += 1;
      goldGained += Math.max(5, def.sellValue + g.affixes.length * 8);
    } else {
      kept.push(g);
    }
  }
  if (sold === 0) return { nextDepot: depot, sold: 0, goldGained: 0 };
  const nextDepot: DepotState = {
    ...depot,
    gold: Math.min(9_999_999, depot.gold + goldGained),
    gearStash: kept,
  };
  saveDepot(nextDepot);
  return { nextDepot, sold, goldGained };
}

export function bulkSalvageDuplicateGear(
  depot: DepotState,
  excludedUids?: ReadonlySet<string>,
): { nextDepot: DepotState; salvaged: number; dustGained: number } {
  const bestByItemId = new Map<string, string>();
  const bestScore = new Map<string, number>();
  for (const g of depot.gearStash ?? []) {
    const sc = getGearInstanceScore(g) + (g.favorite ? 1000 : 0);
    if (sc > (bestScore.get(g.itemId) ?? -Infinity)) {
      bestScore.set(g.itemId, sc);
      bestByItemId.set(g.itemId, g.uid);
    }
  }
  let salvaged = 0;
  let dustGained = 0;
  const kept: GearInstance[] = [];
  for (const g of depot.gearStash ?? []) {
    const isBest = bestByItemId.get(g.itemId) === g.uid;
    const eligible =
      !isBest &&
      !g.favorite &&
      !g.corruptedImplicit &&
      !excludedUids?.has(g.uid) &&
      isSalvageableEquipment(g.itemId);
    if (eligible) {
      salvaged += 1;
      dustGained += getSalvageDustValue(g.itemId) + g.affixes.reduce((s, a) => s + a.tier * 2, 0);
    } else {
      kept.push(g);
    }
  }
  if (salvaged === 0) return { nextDepot: depot, salvaged: 0, dustGained: 0 };
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    gearStash: kept,
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + dustGained),
      totalSalvaged: Math.min(999_999, prevForge.totalSalvaged + salvaged),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, salvaged, dustGained };
}

export function bulkSalvageOffClassGear(
  depot: DepotState,
  vocationId: VocationId,
  excludedUids?: ReadonlySet<string>,
): { nextDepot: DepotState; salvaged: number; dustGained: number } {
  let salvaged = 0;
  let dustGained = 0;
  const kept: GearInstance[] = [];
  for (const g of depot.gearStash ?? []) {
    const def = getItemDef(g.itemId);
    const canWear = canVocationEquip(vocationId, g.itemId).ok;
    const eligible =
      !canWear &&
      !g.favorite &&
      !g.corruptedImplicit &&
      !def?.isClassUnique &&
      !excludedUids?.has(g.uid) &&
      isSalvageableEquipment(g.itemId);
    if (eligible) {
      salvaged += 1;
      dustGained += getSalvageDustValue(g.itemId) + g.affixes.reduce((s, a) => s + a.tier * 2, 0);
    } else {
      kept.push(g);
    }
  }
  if (salvaged === 0) return { nextDepot: depot, salvaged: 0, dustGained: 0 };
  const prevForge = depot.forge ?? createDefaultForgeState();
  const nextDepot: DepotState = {
    ...depot,
    gearStash: kept,
    forge: {
      ...prevForge,
      abyssalDust: Math.min(999_999, prevForge.abyssalDust + dustGained),
      totalSalvaged: Math.min(999_999, prevForge.totalSalvaged + salvaged),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, salvaged, dustGained };
}

export function forgeCraftingOrb(
  depot: DepotState,
  orbId: 'chaos_orb' | 'exalt_orb',
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const prevForge = depot.forge ?? createDefaultForgeState();
  if (orbId === 'chaos_orb') {
    if (depot.gold < CHAOS_CRAFT_GOLD) return { nextDepot: depot, ok: false, reason: `Needs ${CHAOS_CRAFT_GOLD} gp` };
    if (prevForge.abyssalDust < CHAOS_CRAFT_DUST) {
      return { nextDepot: depot, ok: false, reason: `Needs ${CHAOS_CRAFT_DUST} Abyssal Dust` };
    }
    const nextDepot: DepotState = {
      ...depot,
      gold: depot.gold - CHAOS_CRAFT_GOLD,
      forge: {
        ...prevForge,
        abyssalDust: prevForge.abyssalDust - CHAOS_CRAFT_DUST,
        chaosOrbs: Math.min(9999, (prevForge.chaosOrbs ?? 0) + 1),
      },
    };
    saveDepot(nextDepot);
    return { nextDepot, ok: true };
  }
  if (prevForge.bossEmbers < EXALT_CRAFT_EMBERS) {
    return { nextDepot: depot, ok: false, reason: `Needs ${EXALT_CRAFT_EMBERS} Boss Ember` };
  }
  if (prevForge.abyssalDust < EXALT_CRAFT_DUST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${EXALT_CRAFT_DUST} Abyssal Dust` };
  }
  const nextDepot: DepotState = {
    ...depot,
    forge: {
      ...prevForge,
      bossEmbers: prevForge.bossEmbers - EXALT_CRAFT_EMBERS,
      abyssalDust: prevForge.abyssalDust - EXALT_CRAFT_DUST,
      exaltOrbs: Math.min(9999, (prevForge.exaltOrbs ?? 0) + 1),
    },
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function useCraftingOrbOnGear(
  depot: DepotState,
  uid: string,
  orbId: CraftingOrbId,
  rng: () => number = Math.random,
): { nextDepot: DepotState; ok: boolean; summary: string; outcome?: string } {
  const prevForge = depot.forge ?? createDefaultForgeState();
  const idx = (depot.gearStash ?? []).findIndex((g) => g.uid === uid);
  if (idx < 0) return { nextDepot: depot, ok: false, summary: 'Select an item from your Vault first.' };
  const target = depot.gearStash[idx]!;

  const orbCount =
    orbId === 'chaos_orb'
      ? prevForge.chaosOrbs ?? 0
      : orbId === 'exalt_orb'
        ? prevForge.exaltOrbs ?? 0
        : prevForge.corruptionOrbs ?? 0;
  if (orbCount <= 0) {
    return { nextDepot: depot, ok: false, summary: 'You do not hold any of this Crafting Orb.' };
  }

  let res: { ok: boolean; next: GearInstance; summary: string; outcome?: string };
  if (orbId === 'chaos_orb') {
    res = applyChaosReforge(target, rng);
  } else if (orbId === 'exalt_orb') {
    res = applyExaltSlam(target, rng);
  } else {
    res = applyAbyssalCorruption(target, rng);
  }
  if (!res.ok) return { nextDepot: depot, ok: false, summary: res.summary };

  const nextGearStash = depot.gearStash.map((g, i) => (i === idx ? res.next : g));
  const nextForge: ForgeState = {
    ...prevForge,
    chaosOrbs: orbId === 'chaos_orb' ? Math.max(0, (prevForge.chaosOrbs ?? 0) - 1) : (prevForge.chaosOrbs ?? 0),
    exaltOrbs: orbId === 'exalt_orb' ? Math.max(0, (prevForge.exaltOrbs ?? 0) - 1) : (prevForge.exaltOrbs ?? 0),
    corruptionOrbs:
      orbId === 'corruption_orb' ? Math.max(0, (prevForge.corruptionOrbs ?? 0) - 1) : (prevForge.corruptionOrbs ?? 0),
  };
  const nextDepot: DepotState = {
    ...depot,
    gearStash: nextGearStash,
    forge: nextForge,
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true, summary: res.summary, outcome: res.outcome };
}

// ── Milestone 7.0B: Account-Wide 18-Node Abyssal Atlas Tree ──

export function computeEarnedAtlasPoints(depot: DepotState): number {
  const campaignCleared = Math.min(
    4,
    Math.max(
      Math.max(0, (depot.unlockedMaxFloor ?? 1) - 1),
      (depot.deepestAbyssDepth ?? 0) >= 4 ? 4 : 0,
    ),
  );
  const endlessCleared = Math.max(0, Math.min(12, (depot.deepestAbyssDepth ?? 0) - 4));
  const pinnaclePts =
    ((depot.pinnacleClears?.demon_crucible ?? 0) > 0 ? 1 : 0) +
    ((depot.pinnacleClears?.cinder_labyrinth ?? 0) > 0 ? 1 : 0);
  return Math.min(MAX_ATLAS_POINTS, campaignCleared + endlessCleared + pinnaclePts);
}

export function allocateAtlasNode(
  depot: DepotState,
  nodeId: AtlasNodeId,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  const def = ATLAS_NODES[nodeId];
  if (!def) return { nextDepot: depot, ok: false, reason: 'Unknown Atlas node.' };
  const current = depot.atlasNodes ?? [];
  if (current.includes(nodeId)) {
    return { nextDepot: depot, ok: false, reason: 'Node already allocated.' };
  }
  const totalPts = computeEarnedAtlasPoints(depot);
  if (current.length >= totalPts) {
    return {
      nextDepot: depot,
      ok: false,
      reason: `No unspent Atlas Points (${current.length}/${totalPts} used). Clear deeper Floors, Endless Depths, or Pinnacles!`,
    };
  }
  if (def.requires && !current.includes(def.requires)) {
    return {
      nextDepot: depot,
      ok: false,
      reason: `Requires ${ATLAS_NODES[def.requires].name} first.`,
    };
  }
  const nextDepot: DepotState = {
    ...depot,
    atlasNodes: [...current, nodeId],
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

export function respecAtlasTree(
  depot: DepotState,
): { nextDepot: DepotState; ok: boolean; reason?: string } {
  if ((depot.atlasNodes ?? []).length === 0) {
    return { nextDepot: depot, ok: false, reason: 'No allocated Atlas nodes to reset.' };
  }
  if (depot.gold < ATLAS_RESPEC_GOLD_COST) {
    return { nextDepot: depot, ok: false, reason: `Needs ${ATLAS_RESPEC_GOLD_COST} gp to respec.` };
  }
  const nextDepot: DepotState = {
    ...depot,
    gold: depot.gold - ATLAS_RESPEC_GOLD_COST,
    atlasNodes: [],
  };
  saveDepot(nextDepot);
  return { nextDepot, ok: true };
}

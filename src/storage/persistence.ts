import type { BlessingId, EquipmentSlot, VocationId } from '../data/types';
import type { RunSummary } from '../sim/engine';
import type { InventoryStack } from '../sim/types';

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface UserSettings {
  muted: boolean;
  sfxVolume: number;
  musicMuted: boolean;
  musicVolume: number;
  screenShake: boolean;
  hitStop: boolean;
  autoLockTarget: boolean;
  touchControlsMode: TouchControlsMode;
}

export interface DepotState {
  version: 1;
  gold: number;
  stash: InventoryStack[];
  bestiaryKills: Record<string, number>;
  /** Permanent list of discovered Rare/Epic/Legendary relic IDs */
  discoveredRelics: string[];
  /** Custom Sanctuary hero nickname (synced across live multiplayer Sanctuary Hall!) */
  heroName: string;
  /** Equipped earned Bestiary/Boss title shown in Sanctuary Hall */
  activeTitle: string;
  runHistory: RunSummary[];
  settings: UserSettings;
  lastVocation: VocationId;
  /** Permanently promoted vocations purchased at the Sanctuary Vocation Altar */
  promotedVocations: VocationId[];
  /** Active per-run Temple Blessings purchased from Priestess Lyssa (consumed on death) */
  activeBlessings: BlessingId[];
  /** Highest floor unlocked for direct Catacombs Stairs waypoint descent (1..4) */
  unlockedMaxFloor: number;
  /** True once player has slain at least one Raid Boss (unlocks permanent Promotions) */
  cinderlordDefeated: boolean;
}

const STORAGE_KEY = 'survivor_hardcore_depot_v1';

export function createDefaultDepot(): DepotState {
  return {
    version: 1,
    gold: 120,
    stash: [
      { itemId: 'health_potion', count: 3 },
      { itemId: 'mana_potion', count: 3 },
      { itemId: 'rune_death', count: 2 },
    ],
    bestiaryKills: {},
    discoveredRelics: [],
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
      autoLockTarget: true,
      touchControlsMode: 'auto',
    },
    lastVocation: 'knight',
    promotedVocations: [],
    activeBlessings: [],
    unlockedMaxFloor: 1,
    cinderlordDefeated: false,
  };
}

export function loadDepot(): DepotState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultDepot();
    const parsed = JSON.parse(raw) as Partial<DepotState>;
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
      const id = migrateItemId(s.itemId);
      const found = stash.find((x) => x.itemId === id);
      if (found) found.count += s.count;
      else stash.push({ itemId: id, count: s.count });
    }
    return {
      version: 1,
      gold: typeof parsed.gold === 'number' ? parsed.gold : base.gold,
      stash,
      bestiaryKills: parsed.bestiaryKills ?? {},
      discoveredRelics: Array.isArray(parsed.discoveredRelics)
        ? parsed.discoveredRelics.filter((x): x is string => typeof x === 'string')
        : [],
      heroName:
        typeof parsed.heroName === 'string' && parsed.heroName.trim().length > 0
          ? parsed.heroName.trim().slice(0, 18)
          : base.heroName,
      activeTitle: typeof parsed.activeTitle === 'string' ? parsed.activeTitle.slice(0, 24) : '',
      runHistory: Array.isArray(parsed.runHistory) ? parsed.runHistory.slice(0, 20) : [],
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      lastVocation:
        parsed.lastVocation === 'sorcerer' ||
        parsed.lastVocation === 'paladin' ||
        parsed.lastVocation === 'druid'
          ? parsed.lastVocation
          : 'knight',
      promotedVocations: Array.isArray(parsed.promotedVocations)
        ? (parsed.promotedVocations.filter(
            (v) => v === 'knight' || v === 'sorcerer' || v === 'paladin' || v === 'druid',
          ) as VocationId[])
        : [],
      activeBlessings: Array.isArray(parsed.activeBlessings)
        ? (parsed.activeBlessings.filter(
            (b) => b === 'preservation' || b === 'phoenix' || b === 'wisdom',
          ) as BlessingId[])
        : [],
      unlockedMaxFloor:
        typeof parsed.unlockedMaxFloor === 'number'
          ? Math.max(1, Math.min(4, Math.floor(parsed.unlockedMaxFloor)))
          : 1,
      cinderlordDefeated: Boolean(parsed.cinderlordDefeated),
    };
  } catch {
    return createDefaultDepot();
  }
}

export function saveDepot(depot: DepotState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(depot));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function addItemToStash(stash: InventoryStack[], itemId: string, count = 1): InventoryStack[] {
  const next = stash.map((s) => ({ ...s }));
  const found = next.find((s) => s.itemId === itemId);
  if (found) found.count += count;
  else next.push({ itemId, count });
  return next;
}

export function removeItemFromStash(
  stash: InventoryStack[],
  itemId: string,
  count = 1,
): InventoryStack[] {
  const next = stash.map((s) => ({ ...s }));
  const idx = next.findIndex((s) => s.itemId === itemId);
  if (idx === -1) return next;
  next[idx]!.count -= count;
  if (next[idx]!.count <= 0) next.splice(idx, 1);
  return next;
}

const STARTER_ITEM_IDS = new Set([
  'spike_sword',
  'dwarven_shield',
  'plate_armor',
  'wand_of_vortex',
  'spellbook_enlightenment',
  'spirit_cloak',
  'hunting_spear',
  'hunting_bow',
  'ranger_jerkin',
  'hailstorm_rod',
  'mossbound_robe',
]);

/**
 * Banks extracted (or Amulet-of-Loss / Blessing-of-Preservation protected) equipment,
 * backpack items, and gold back into the persistent Depot, and updates floor/boss unlocks.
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
  },
): DepotState {
  let stash = depot.stash.map((s) => ({ ...s }));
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

  if (saveItems) {
    gold += goldEarned;
    for (const itemId of Object.values(equipment)) {
      if (!itemId) continue;
      if (!STARTER_ITEM_IDS.has(itemId)) {
        stash = addItemToStash(stash, itemId, 1);
      }
    }
    for (const stack of backpack) {
      if (stack.count > 0) {
        stash = addItemToStash(stash, stack.itemId, stack.count);
      }
    }
  } else if (preservation) {
    // Blessing of Preservation rescues 50% unbanked Gold + equipped non-starter Weapon on Hardcore death!
    gold += Math.floor(goldEarned * 0.5);
    const wep = equipment.weapon;
    if (wep && !STARTER_ITEM_IDS.has(wep)) {
      stash = addItemToStash(stash, wep, 1);
    }
  }

  const unlockedMaxFloor = Math.max(
    depot.unlockedMaxFloor,
    summary.bossDefeated ? Math.min(4, summary.floorNumber + 1) : summary.floorNumber,
  );
  const cinderlordDefeated = depot.cinderlordDefeated || summary.bossDefeated;

  const next: DepotState = {
    ...depot,
    gold,
    stash,
    bestiaryKills,
    discoveredRelics: [...relicSet],
    activeBlessings: died ? [] : depot.activeBlessings,
    unlockedMaxFloor,
    cinderlordDefeated,
    runHistory: [summary, ...depot.runHistory].slice(0, 20),
  };
  saveDepot(next);
  return next;
}

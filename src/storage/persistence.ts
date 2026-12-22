import type { EquipmentSlot, VocationId } from '../data/types';
import type { RunSummary } from '../sim/engine';
import type { InventoryStack } from '../sim/types';

export type TouchControlsMode = 'auto' | 'on' | 'off';

export interface UserSettings {
  muted: boolean;
  sfxVolume: number;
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
  runHistory: RunSummary[];
  settings: UserSettings;
  lastVocation: VocationId;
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
    runHistory: [],
    settings: {
      muted: false,
      sfxVolume: 0.55,
      screenShake: true,
      hitStop: true,
      autoLockTarget: true,
      touchControlsMode: 'auto',
    },
    lastVocation: 'knight',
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
      runHistory: Array.isArray(parsed.runHistory) ? parsed.runHistory.slice(0, 20) : [],
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      lastVocation:
        parsed.lastVocation === 'sorcerer' ||
        parsed.lastVocation === 'paladin' ||
        parsed.lastVocation === 'druid'
          ? parsed.lastVocation
          : 'knight',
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

/**
 * Banks extracted (or Amulet-of-Loss-protected) equipment, backpack items,
 * and gold back into the persistent Depot.
 */
export function bankRunLootToDepot(
  depot: DepotState,
  goldEarned: number,
  equipment: Partial<Record<EquipmentSlot, string>>,
  backpack: InventoryStack[],
  summary: RunSummary,
  saveItems: boolean,
): DepotState {
  let stash = depot.stash.map((s) => ({ ...s }));
  let gold = depot.gold;

  if (saveItems) {
    gold += goldEarned;
    for (const itemId of Object.values(equipment)) {
      if (!itemId) continue;
      // Don't flood stash with default starter white items unless players want them — keep upgrades & rare gear
      if (
        itemId !== 'spike_sword' &&
        itemId !== 'dwarven_shield' &&
        itemId !== 'plate_armor' &&
        itemId !== 'wand_of_vortex' &&
        itemId !== 'spellbook_enlightenment' &&
        itemId !== 'spirit_cloak' &&
        itemId !== 'hunting_spear' &&
        itemId !== 'hunting_bow' &&
        itemId !== 'ranger_jerkin' &&
        itemId !== 'hailstorm_rod' &&
        itemId !== 'mossbound_robe'
      ) {
        stash = addItemToStash(stash, itemId, 1);
      }
    }
    for (const stack of backpack) {
      if (stack.count > 0) {
        stash = addItemToStash(stash, stack.itemId, stack.count);
      }
    }
  }

  const next: DepotState = {
    ...depot,
    gold,
    stash,
    runHistory: [summary, ...depot.runHistory].slice(0, 20),
  };
  saveDepot(next);
  return next;
}

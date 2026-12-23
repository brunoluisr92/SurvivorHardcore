import type { FallenHeroGrave } from '../data/graves';
import { getItemDef } from '../data/items';
import { MONSTERS } from '../data/monsters';
import type { VocationId } from '../data/types';

let gravesApiSupported: boolean | null = null;
let gravesApiCheckedAt = 0;
const API_RETRY_TTL_MS = 30_000;

function getApiBase(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SANCTUARY_WS_URL;
  if (envUrl) {
    const httpUrl = envUrl.replace(/^ws:/i, 'http:').replace(/^wss:/i, 'https:').replace(/\/+$/, '');
    if (
      typeof window !== 'undefined' &&
      window.location.protocol === 'https:' &&
      httpUrl.startsWith('http://')
    ) {
      return '';
    }
    return httpUrl;
  }
  if (
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
  ) {
    return 'http://127.0.0.1:8787';
  }
  return '';
}

async function checkGravesApiSupport(): Promise<string | null> {
  const base = getApiBase();
  if (!base) return null;
  if (gravesApiSupported === true) return base;
  if (gravesApiSupported === false && Date.now() - gravesApiCheckedAt < API_RETRY_TTL_MS) {
    return null;
  }
  gravesApiCheckedAt = Date.now();
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) });
    if (!res.ok) {
      gravesApiSupported = false;
      return null;
    }
    const data = (await res.json()) as { gravesApi?: boolean };
    gravesApiSupported = Boolean(data.gravesApi);
    return gravesApiSupported ? base : null;
  } catch {
    gravesApiSupported = false;
    return null;
  }
}

function sanitizeRemoteGrave(raw: unknown): FallenHeroGrave | null {
  if (!raw || typeof raw !== 'object') return null;
  const g = raw as Record<string, unknown>;
  if (typeof g.id !== 'string' || typeof g.heroName !== 'string') return null;
  const killerId = typeof g.killerId === 'string' ? g.killerId : '';
  const monsterDef = Object.hasOwn(MONSTERS, killerId) ? MONSTERS[killerId] : null;
  // Never allow poisoned remote graves to crash the 60 Hz loop or spawn Raid Bosses on Floor -1!
  if (!monsterDef || monsterDef.isBoss) return null;
  const droppedItemId = typeof g.droppedItemId === 'string' ? g.droppedItemId : '';
  const itemDef = getItemDef(droppedItemId);
  if (!itemDef || itemDef.category !== 'equipment' || droppedItemId === 'amulet_of_loss') return null;

  const vocRaw = g.vocationId;
  const vocationId: VocationId =
    vocRaw === 'adventurer' ||
    vocRaw === 'knight' ||
    vocRaw === 'sorcerer' ||
    vocRaw === 'paladin' ||
    vocRaw === 'druid'
      ? vocRaw
      : 'knight';

  const level = Number.isFinite(Number(g.level))
    ? Math.max(1, Math.min(200, Math.floor(Number(g.level))))
    : 1;
  const floorNumber = Number.isFinite(Number(g.floorNumber))
    ? Math.max(1, Math.min(4, Math.floor(Number(g.floorNumber))))
    : 1;
  const goldValue = Number.isFinite(Number(g.goldValue))
    ? Math.max(50, Math.min(1200, Math.floor(Number(g.goldValue))))
    : 100;
  const createdAt = Number.isFinite(Number(g.createdAt)) ? Math.max(0, Math.floor(Number(g.createdAt))) : Date.now();

  return {
    id: g.id.slice(0, 48),
    heroName: g.heroName.trim().slice(0, 18) || 'Adventurer',
    level,
    vocationId,
    floorNumber,
    killerId,
    killerName: typeof g.killerName === 'string' ? g.killerName.slice(0, 40) : monsterDef.name,
    droppedItemId,
    goldValue,
    createdAt,
    isRemotePlayer: true,
  };
}

export async function fetchOnlineGraves(): Promise<FallenHeroGrave[]> {
  const base = await checkGravesApiSupport();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/graves`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const data = (await res.json()) as { graves?: unknown[] };
    if (!Array.isArray(data.graves)) return [];
    const out: FallenHeroGrave[] = [];
    for (const raw of data.graves.slice(0, 40)) {
      const clean = sanitizeRemoteGrave(raw);
      if (clean) out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

export async function publishOnlineGrave(grave: FallenHeroGrave, nameToken?: string): Promise<void> {
  const base = await checkGravesApiSupport();
  if (!base) return;
  try {
    await fetch(`${base}/api/graves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...grave, ...(nameToken ? { nameToken } : {}) }),
      signal: AbortSignal.timeout(1800),
    });
  } catch {
    // Offline gracefully
  }
}

export async function notifyGraveConsecrated(
  graveId: string,
  consecratorName?: string,
  nameToken?: string,
): Promise<void> {
  const base = await checkGravesApiSupport();
  if (!base) return;
  try {
    await fetch(`${base}/api/graves/consecrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        graveId,
        ...(consecratorName ? { consecratorName } : {}),
        ...(nameToken ? { nameToken } : {}),
      }),
      signal: AbortSignal.timeout(1800),
    });
  } catch {
    // Offline gracefully
  }
}

export async function claimOnlineTributes(name: string, token?: string): Promise<number> {
  const base = await checkGravesApiSupport();
  if (!base || !name) return 0;
  try {
    const res = await fetch(`${base}/api/graves/tributes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, token }),
      signal: AbortSignal.timeout(1800),
    });
    if (!res.ok) return 0;
    const data = (await res.json()) as { gold?: number };
    return Math.max(0, Math.min(50000, Math.floor(Number(data.gold) || 0)));
  } catch {
    return 0;
  }
}

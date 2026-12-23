import {
  getGauntletTierForScore,
  type GauntletLeaderboardEntry,
  type HauntedGhostTrail,
} from '../data/gauntlet';
import type { ChosenVocationId } from '../data/types';

let gauntletApiSupported: boolean | null = null;
let gauntletApiCheckedAt = 0;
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

async function checkGauntletApiSupport(): Promise<string | null> {
  const base = getApiBase();
  if (!base) return null;
  if (gauntletApiSupported === true) return base;
  if (gauntletApiSupported === false && Date.now() - gauntletApiCheckedAt < API_RETRY_TTL_MS) {
    return null;
  }
  gauntletApiCheckedAt = Date.now();
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) });
    if (!res.ok) {
      gauntletApiSupported = false;
      return null;
    }
    const data = (await res.json()) as { gauntletApi?: boolean };
    gauntletApiSupported = Boolean(data.gauntletApi);
    return gauntletApiSupported ? base : null;
  } catch {
    gauntletApiSupported = false;
    return null;
  }
}

function sanitizeVoc(v: unknown): ChosenVocationId {
  return v === 'sorcerer' || v === 'paladin' || v === 'druid' ? v : 'knight';
}

function sanitizeRemoteEntry(raw: unknown): GauntletLeaderboardEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  if (typeof e.id !== 'string' || typeof e.heroName !== 'string') return null;
  const dateKey = typeof e.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.dateKey) ? e.dateKey : '';
  if (!dateKey) return null;
  const score = Number.isFinite(Number(e.score))
    ? Math.max(0, Math.min(250_000, Math.floor(Number(e.score))))
    : 0;
  const tier = getGauntletTierForScore(score);
  const vocationId = sanitizeVoc(e.vocationId);

  let ghost: HauntedGhostTrail | undefined;
  if (e.ghost && typeof e.ghost === 'object') {
    const rg = e.ghost as Record<string, unknown>;
    if (Array.isArray(rg.samples)) {
      const cleanSamples: HauntedGhostTrail['samples'] = [];
      let lastT = -1;
      for (const s of rg.samples.slice(0, 960)) {
        if (!s || typeof s !== 'object') continue;
        const sr = s as Record<string, unknown>;
        const t = Number(sr.t);
        const x = Number(sr.x);
        const y = Number(sr.y);
        if (!Number.isFinite(t) || !Number.isFinite(x) || !Number.isFinite(y) || t < lastT) continue;
        lastT = Math.max(0, Math.min(600, t));
        cleanSamples.push({
          t: lastT,
          x: Math.max(0, Math.min(2400, Math.round(x))),
          y: Math.max(0, Math.min(2400, Math.round(y))),
          facing: sr.facing === 'up' || sr.facing === 'left' || sr.facing === 'right' ? sr.facing : 'down',
          floor: Math.max(1, Math.min(8, Math.floor(Number(sr.floor) || 1))),
        });
      }
      if (cleanSamples.length > 2) {
        const rd = rg.diedAt && typeof rg.diedAt === 'object' ? (rg.diedAt as Record<string, unknown>) : null;
        ghost = {
          id: typeof rg.id === 'string' ? rg.id.slice(0, 48) : `gh_${e.id.slice(0, 16)}`,
          heroName: e.heroName.trim().slice(0, 18) || 'Hero',
          vocationId,
          score,
          tier,
          ...(rd && Number.isFinite(Number(rd.x)) && Number.isFinite(Number(rd.y))
            ? {
                diedAt: {
                  x: Math.max(0, Math.min(2400, Math.round(Number(rd.x)))),
                  y: Math.max(0, Math.min(2400, Math.round(Number(rd.y)))),
                  floor: Math.max(1, Math.min(8, Math.floor(Number(rd.floor) || 1))),
                  killerName: typeof rd.killerName === 'string' ? rd.killerName.slice(0, 40) : 'Catacombs',
                  t: Math.max(0, Math.min(600, Number(rd.t) || 0)),
                },
              }
            : {}),
          samples: cleanSamples,
        };
      }
    }
  }

  return {
    id: e.id.slice(0, 48),
    dateKey,
    heroName: e.heroName.trim().slice(0, 18) || 'Hero',
    vocationId,
    score,
    tier,
    floorReached: Math.max(1, Math.min(10, Math.floor(Number(e.floorReached) || 1))),
    kills: Math.max(0, Math.min(9999, Math.floor(Number(e.kills) || 0))),
    gold: Math.max(0, Math.min(999_999, Math.floor(Number(e.gold) || 0))),
    elapsedSeconds: Math.max(0, Math.min(3600, Math.round(Number(e.elapsedSeconds) || 0))),
    bossDefeated: Boolean(e.bossDefeated),
    createdAt: Number.isFinite(Number(e.createdAt)) ? Math.max(0, Math.floor(Number(e.createdAt))) : Date.now(),
    ghost,
  };
}

export async function fetchDailyGauntletLeaderboard(
  dateKey: string,
): Promise<GauntletLeaderboardEntry[]> {
  const base = await checkGauntletApiSupport();
  if (!base) return [];
  try {
    const res = await fetch(
      `${base}/api/gauntlet/daily?date=${encodeURIComponent(dateKey)}`,
      { signal: AbortSignal.timeout(1500) },
    );
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: unknown[] };
    if (!Array.isArray(data.entries)) return [];
    return data.entries
      .slice(0, 20)
      .map(sanitizeRemoteEntry)
      .filter((x): x is GauntletLeaderboardEntry => x !== null);
  } catch {
    return [];
  }
}

export async function submitDailyGauntletRun(
  entry: Omit<GauntletLeaderboardEntry, 'id' | 'createdAt'> & { nameToken?: string },
): Promise<{ ok: boolean; rank?: number; entries: GauntletLeaderboardEntry[] }> {
  const base = await checkGauntletApiSupport();
  if (!base) return { ok: false, entries: [] };
  try {
    const res = await fetch(`${base}/api/gauntlet/daily`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
      signal: AbortSignal.timeout(2200),
    });
    if (!res.ok) return { ok: false, entries: [] };
    const data = (await res.json()) as {
      ok?: boolean;
      rank?: number;
      entries?: unknown[];
    };
    return {
      ok: Boolean(data.ok),
      rank: typeof data.rank === 'number' && Number.isFinite(data.rank) ? data.rank : undefined,
      entries: Array.isArray(data.entries)
        ? data.entries
            .slice(0, 20)
            .map(sanitizeRemoteEntry)
            .filter((x): x is GauntletLeaderboardEntry => x !== null)
        : [],
    };
  } catch {
    return { ok: false, entries: [] };
  }
}

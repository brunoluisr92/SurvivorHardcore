import type { GauntletLeaderboardEntry } from '../data/gauntlet';

let gauntletApiSupported: boolean | null = null;

function getApiBase(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_SANCTUARY_WS_URL;
  if (envUrl) {
    return envUrl.replace(/^ws:/i, 'http:').replace(/^wss:/i, 'https:').replace(/\/+$/, '');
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
  if (gauntletApiSupported === false) return null;
  if (gauntletApiSupported === true) return base;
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
    const data = (await res.json()) as { entries?: GauntletLeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export async function submitDailyGauntletRun(
  entry: Omit<GauntletLeaderboardEntry, 'id' | 'createdAt'>,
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
      entries?: GauntletLeaderboardEntry[];
    };
    return {
      ok: Boolean(data.ok),
      rank: data.rank,
      entries: Array.isArray(data.entries) ? data.entries : [],
    };
  } catch {
    return { ok: false, entries: [] };
  }
}

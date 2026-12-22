import type { FallenHeroGrave } from '../data/graves';

let gravesApiSupported: boolean | null = null;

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

async function checkGravesApiSupport(): Promise<string | null> {
  const base = getApiBase();
  if (!base) return null;
  if (gravesApiSupported === false) return null;
  if (gravesApiSupported === true) return base;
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

export async function fetchOnlineGraves(): Promise<FallenHeroGrave[]> {
  const base = await checkGravesApiSupport();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/api/graves`, { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return [];
    const data = (await res.json()) as { graves?: FallenHeroGrave[] };
    if (!Array.isArray(data.graves)) return [];
    return data.graves.map((g) => ({ ...g, isRemotePlayer: true }));
  } catch {
    return [];
  }
}

export async function publishOnlineGrave(grave: FallenHeroGrave): Promise<void> {
  const base = await checkGravesApiSupport();
  if (!base) return;
  try {
    await fetch(`${base}/api/graves`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(grave),
      signal: AbortSignal.timeout(1800),
    });
  } catch {
    // Offline gracefully
  }
}

export async function notifyGraveConsecrated(graveId: string): Promise<void> {
  const base = await checkGravesApiSupport();
  if (!base) return;
  try {
    await fetch(`${base}/api/graves/consecrate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ graveId }),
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
    return Math.max(0, Math.floor(Number(data.gold) || 0));
  } catch {
    return 0;
  }
}

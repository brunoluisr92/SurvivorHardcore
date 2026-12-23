import { getWeeklyWorldOath, type WeeklyWorldOathDef } from '../data/bounties';
import { getSanctuaryApiBase } from './apiBase';

export interface WeeklyOathStatus {
  oath: WeeklyWorldOathDef;
  progress: number;
  contributors: number;
  completed: boolean;
  source: 'online' | 'local';
}

export interface SanctuaryPulseSummary {
  online: number;
  registeredHeroes: number;
  topGauntlet?: {
    heroName: string;
    score: number;
    vocationId: string;
  };
  latestGrave?: {
    heroName: string;
    level: number;
    floorNumber: number;
    killerName: string;
  };
  worldOath?: {
    weekKey: string;
    progress: number;
    goal: number;
  };
}

let pulseApiSupported: boolean | null = null;
let oathApiSupported: boolean | null = null;
let apiCheckedAt = 0;
const API_RETRY_TTL_MS = 30_000;

async function probeBountyCapabilities(): Promise<string | null> {
  const base = getSanctuaryApiBase();
  if (!base) return null;
  if (pulseApiSupported !== null && Date.now() - apiCheckedAt < API_RETRY_TTL_MS) {
    return base;
  }
  apiCheckedAt = Date.now();
  try {
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(1000) });
    if (!res.ok) {
      pulseApiSupported = false;
      oathApiSupported = false;
      return null;
    }
    const data = (await res.json()) as { pulseApi?: boolean; oathApi?: boolean };
    pulseApiSupported = Boolean(data.pulseApi);
    oathApiSupported = Boolean(data.oathApi);
    return base;
  } catch {
    pulseApiSupported = false;
    oathApiSupported = false;
    return null;
  }
}

export async function fetchSanctuaryPulse(): Promise<SanctuaryPulseSummary | null> {
  const base = await probeBountyCapabilities();
  if (!base || !pulseApiSupported) return null;
  try {
    const res = await fetch(`${base}/api/pulse`, { signal: AbortSignal.timeout(1400) });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SanctuaryPulseSummary>;
    return {
      online: Math.max(0, Math.floor(Number(data.online) || 0)),
      registeredHeroes: Math.max(0, Math.floor(Number(data.registeredHeroes) || 0)),
      topGauntlet: data.topGauntlet,
      latestGrave: data.latestGrave,
      worldOath: data.worldOath,
    };
  } catch {
    return null;
  }
}

export async function fetchWeeklyOathStatus(localKillsFallback = 0): Promise<WeeklyOathStatus> {
  const oath = getWeeklyWorldOath();
  const base = await probeBountyCapabilities();
  if (base && oathApiSupported) {
    try {
      const res = await fetch(`${base}/api/oath/weekly`, { signal: AbortSignal.timeout(1400) });
      if (res.ok) {
        const data = (await res.json()) as {
          progress?: number;
          contributors?: number;
        };
        const progress = Math.max(0, Math.floor(Number(data.progress) || 0));
        return {
          oath,
          progress,
          contributors: Math.max(0, Math.floor(Number(data.contributors) || 0)),
          completed: progress >= oath.goal,
          source: 'online',
        };
      }
    } catch {
      // Offline fallback below
    }
  }
  const progress = Math.max(0, Math.floor(localKillsFallback));
  return {
    oath,
    progress,
    contributors: progress > 0 ? 1 : 0,
    completed: progress >= oath.goal,
    source: 'local',
  };
}

export async function reportWeeklyOathProgress(payload: {
  heroName: string;
  nameToken?: string;
  killsDelta: number;
  bossesDelta: number;
}): Promise<void> {
  const base = await probeBountyCapabilities();
  if (!base || !oathApiSupported) return;
  if (payload.killsDelta <= 0 && payload.bossesDelta <= 0) return;
  try {
    await fetch(`${base}/api/oath/progress`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1600),
    });
  } catch {
    // Offline gracefully
  }
}

export async function reportVerifiedHeraldMilestone(payload: {
  heroName: string;
  nameToken?: string;
  kind: 'awakening' | 'boss_kill' | 'bounty_avenged' | 'oath_claimed';
  detail: string;
}): Promise<void> {
  const base = await probeBountyCapabilities();
  if (!base || !oathApiSupported || !payload.heroName) return;
  try {
    await fetch(`${base}/api/herald/milestone`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1600),
    });
  } catch {
    // Offline gracefully
  }
}

import type { ChosenVocationId, Direction4 } from '../data/types';
import type { GauntletTier, GhostSample, HauntedGhostTrail } from '../data/gauntlet';

const SAMPLE_INTERVAL = 0.25; // 4 Hz compact trail (~240 samples/min, <4 KB serialized)
const MAX_SAMPLES = 960; // Up to 4 minutes of full smooth replay

export class GhostRecorder {
  private samples: GhostSample[] = [];
  private accum = 0;

  recordStep(dt: number, elapsedTime: number, x: number, y: number, facing: Direction4, floor: number): void {
    this.accum += dt;
    if (this.samples.length === 0 || this.accum >= SAMPLE_INTERVAL) {
      this.accum = 0;
      if (this.samples.length < MAX_SAMPLES) {
        this.samples.push({
          t: Number(elapsedTime.toFixed(2)),
          x: Math.round(x),
          y: Math.round(y),
          facing,
          floor,
        });
      }
    }
  }

  buildTrail(meta: {
    id: string;
    heroName: string;
    vocationId: ChosenVocationId;
    score: number;
    tier: GauntletTier;
    isPersonalBest?: boolean;
    diedAt?: { x: number; y: number; floor: number; killerName: string; t: number };
  }): HauntedGhostTrail {
    return {
      ...meta,
      samples: this.samples.slice(0, MAX_SAMPLES),
    };
  }
}

export interface GhostPose {
  trail: HauntedGhostTrail;
  x: number;
  y: number;
  facing: Direction4;
  visible: boolean;
  hasFallen: boolean;
}

/**
 * Samples a HauntedGhostTrail at `elapsedTime` on `currentFloor` with crisp linear interpolation.
 */
export function sampleGhostPose(
  trail: HauntedGhostTrail,
  elapsedTime: number,
  currentFloor: number,
): GhostPose {
  const samples = trail.samples;
  if (samples.length === 0) {
    return { trail, x: 0, y: 0, facing: 'down', visible: false, hasFallen: false };
  }

  // If the ghost already died at or before elapsedTime on this floor, show its spectral death marker!
  if (trail.diedAt && trail.diedAt.floor === currentFloor && elapsedTime >= trail.diedAt.t) {
    return {
      trail,
      x: trail.diedAt.x,
      y: trail.diedAt.y,
      facing: 'down',
      visible: true,
      hasFallen: true,
    };
  }

  const last = samples[samples.length - 1]!;
  if (elapsedTime > last.t + 1.5) {
    return { trail, x: last.x, y: last.y, facing: last.facing, visible: false, hasFallen: false };
  }

  // Binary search for bracketing samples
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid]!.t <= elapsedTime) lo = mid;
    else hi = mid - 1;
  }

  const a = samples[lo]!;
  const b = samples[Math.min(samples.length - 1, lo + 1)]!;
  if (a.floor !== currentFloor) {
    return { trail, x: a.x, y: a.y, facing: a.facing, visible: false, hasFallen: false };
  }

  const span = b.t - a.t;
  const frac = span > 0.001 && b.floor === currentFloor ? Math.max(0, Math.min(1, (elapsedTime - a.t) / span)) : 0;

  return {
    trail,
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    facing: a.facing,
    visible: true,
    hasFallen: false,
  };
}

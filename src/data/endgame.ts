import { FLOORS } from './floors';
import type { FloorDef, PinnacleMode } from './types';

export interface TerrorizedBiomeState {
  floorNumber: number;
  floorName: string;
  biome: FloorDef['biome'];
  windowIndex: number;
  remainingSeconds: number;
  bonusUniqueMult: number;
  bonusKeyChance: number;
  levelOffset: number;
}

const TERROR_WINDOW_MS = 20 * 60 * 1000; // Rotates every 20 minutes cleanly!

/**
 * Deterministic 20-minute Rotating Terrorized Biome (Diablo II Terror Zones inspired).
 * Keeps Floors -1..-4 permanently exciting & rewarding even for Lv.20+ heroes!
 */
export function getActiveTerrorizedBiome(nowMs = Date.now()): TerrorizedBiomeState {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? nowMs : Date.now();
  const windowIndex = Math.floor(safeNow / TERROR_WINDOW_MS);
  const floorIdx = windowIndex % FLOORS.length;
  const fl = FLOORS[floorIdx]!;
  const elapsedInWindow = safeNow % TERROR_WINDOW_MS;
  const remainingSeconds = Math.max(1, Math.ceil((TERROR_WINDOW_MS - elapsedInWindow) / 1000));
  return {
    floorNumber: fl.floorNumber,
    floorName: fl.name,
    biome: fl.biome,
    windowIndex,
    remainingSeconds,
    bonusUniqueMult: 1.45,
    bonusKeyChance: 0.45,
    levelOffset: 2,
  };
}

/**
 * Builds an official Endless Abyssal Depths FloorDef for Depth -5, -6, -7...
 * Cycles through all 4 biome art sets with escalating corruption, pack speed & bosses!
 */
export function buildEndlessFloorDef(depthNumber: number): FloorDef {
  const depth = Math.max(5, Math.floor(depthNumber));
  const extraDepth = depth - 4; // 1 for -5, 2 for -6, ...
  // Cycle biome art & boss pools smoothly: -5 Catacombs/Cinderlord -> -6 Necropolis/Malakor -> -7 Caldera/Ignis -> -8 Sanctum/Overlord
  const cycleIdx = (depth - 5) % FLOORS.length;
  const template = FLOORS[cycleIdx]!;
  const speedUp = Math.max(0.62, 1 - extraDepth * 0.05);
  const extraAlive = Math.min(18, extraDepth * 3);

  return {
    ...template,
    id: `abyssal_depths_${depth}`,
    floorNumber: depth,
    name: `Abyssal Depths -${depth}`,
    subtitle: `Endless Depth -${depth} • Corrupted ${template.name}`,
    ambientDarkness: Math.min(0.68, template.ambientDarkness + 0.06),
    bossSpawnTime: Math.max(130, 165 - Math.min(35, extraDepth * 5)),
    waves: template.waves.map((w, idx) => ({
      ...w,
      spawnInterval: Number(Math.max(0.58, w.spawnInterval * speedUp).toFixed(2)),
      maxAlive: w.maxAlive + extraAlive,
      announcement:
        idx === 0
          ? `ABYSSAL DEPTH -${depth}: Corrupted ${template.name} (+${extraDepth * 20}% Unique Odds • Guaranteed Abyssal Key on Boss kill)!`
          : w.announcement,
    })),
  };
}

export interface PinnaclePortalDef {
  id: PinnacleMode;
  name: string;
  subtitle: string;
  keyCost: number;
  accentColor: string;
  rewardTitle: string;
  description: string;
  rewardSummary: string;
}

export const PINNACLE_PORTALS: Record<PinnacleMode, PinnaclePortalDef> = {
  demon_crucible: {
    id: 'demon_crucible',
    name: 'The Demon Crucible',
    subtitle: '6×6 No-Kite Iron Chamber • Classic Hardcore Tribute',
    keyCost: 1,
    accentColor: '#ef4444',
    rewardTitle: 'Crucible Champion',
    description:
      'Step into a claustrophobic 6×6 iron killbox against 4 Abyssal Demon Lords firing synchronized cross-beams. Zero room to kite — pure burst, barrier timing & potion discipline.',
    rewardSummary: 'Choice of 1 of 3 Build-Defining Class Uniques + "Crucible Champion" Title + 2 Boss Embers',
  },
  cinder_labyrinth: {
    id: 'cinder_labyrinth',
    name: 'The Cinder Labyrinth',
    subtitle: '4 Timed Blood Seals + Relentless Backspawns → Uber Overlord',
    keyCost: 2,
    accentColor: '#f59e0b',
    rewardTitle: 'Labyrinth Conqueror',
    description:
      'Ignite all 4 quadrant Blood Seals across a burning basalt maze while Punisher packs ambush your rear, then slay the Uber Overlord (+65% HP, Phase II at 65%).',
    rewardSummary: '3× Boss Embers + Guaranteed Build-Defining Class Unique + "Labyrinth Conqueror" Title',
  },
};

export const PINNACLE_PORTAL_LIST: PinnaclePortalDef[] = [
  PINNACLE_PORTALS.demon_crucible,
  PINNACLE_PORTALS.cinder_labyrinth,
];

/**
 * Builds the handcrafted FloorDef for a Pinnacle Portal encounter.
 */
export function buildPinnacleFloorDef(mode: PinnacleMode): FloorDef {
  if (mode === 'demon_crucible') {
    return {
      id: 'pinnacle_demon_crucible',
      floorNumber: 5,
      biome: 'sanctum',
      name: 'The Demon Crucible',
      subtitle: 'Pinnacle Killbox — Slay All 4 Abyssal Demon Lords',
      widthTiles: 16,
      heightTiles: 14,
      tileSize: 32,
      durationSeconds: 180,
      ambientDarkness: 0.42,
      bossId: 'abyssal_overlord',
      bossSpawnTime: 9999,
      waves: [
        {
          startTime: 0,
          endTime: 9999,
          spawnInterval: 999,
          maxAlive: 8,
          weights: [{ monsterId: 'hellhound', weight: 100 }],
          announcement: 'THE DEMON CRUCIBLE SEALS SHUT! 4 Abyssal Demon Lords awaken — survive the 6×6 killbox!',
        },
      ],
    };
  }
  return {
    id: 'pinnacle_cinder_labyrinth',
    floorNumber: 5,
    biome: 'caldera',
    name: 'The Cinder Labyrinth',
    subtitle: 'Pinnacle Gauntlet — Ignite All 4 Blood Seals to Unleash the Uber Overlord',
    widthTiles: 44,
    heightTiles: 34,
    tileSize: 32,
    durationSeconds: 240,
    ambientDarkness: 0.54,
    bossId: 'abyssal_overlord',
    bossSpawnTime: 9999,
    waves: [
      {
        startTime: 0,
        endTime: 9999,
        spawnInterval: 1.05,
        maxAlive: 38,
        weights: [
          { monsterId: 'hellhound', weight: 32 },
          { monsterId: 'shadow_warlock', weight: 28 },
          { monsterId: 'magma_elemental', weight: 22 },
          { monsterId: 'venom_wyvern', weight: 18 },
        ],
        announcement: 'THE CINDER LABYRINTH! Ignite all 4 Blood Seals before the backspawns overwhelm you!',
      },
    ],
  };
}

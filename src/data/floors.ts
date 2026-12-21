import type { FloorDef } from './types';

export const FLOORS: FloorDef[] = [
  {
    id: 'sewers_catacombs',
    floorNumber: 1,
    name: 'Sewers & Catacombs',
    subtitle: 'Floor -1 — Beneath Thais Outskirts',
    widthTiles: 44,
    heightTiles: 34,
    tileSize: 32,
    durationSeconds: 210, // 3.5 minutes until Demodras raid boss
    ambientDarkness: 0.48,
    bossId: 'demodras',
    bossSpawnTime: 195,
    waves: [
      {
        startTime: 0,
        endTime: 40,
        spawnInterval: 1.45,
        maxAlive: 22,
        weights: [
          { monsterId: 'rat', weight: 70 },
          { monsterId: 'rotworm', weight: 30 },
        ],
        announcement: 'You descend into the damp Catacombs. Watch the narrow passages.',
      },
      {
        startTime: 40,
        endTime: 85,
        spawnInterval: 1.15,
        maxAlive: 34,
        weights: [
          { monsterId: 'rat', weight: 30 },
          { monsterId: 'rotworm', weight: 50 },
          { monsterId: 'cyclops', weight: 20 },
        ],
        announcement: 'Heavy footsteps echo through the stone pillars — Cyclops patrol ahead!',
      },
      {
        startTime: 85,
        endTime: 135,
        spawnInterval: 1.05,
        maxAlive: 42,
        weights: [
          { monsterId: 'rotworm', weight: 25 },
          { monsterId: 'cyclops', weight: 45 },
          { monsterId: 'giant_spider', weight: 30 },
        ],
        announcement: 'Webs stretch across the arches... Giant Spiders are hunting!',
      },
      {
        startTime: 135,
        endTime: 195,
        spawnInterval: 1.1,
        maxAlive: 48,
        weights: [
          { monsterId: 'cyclops', weight: 28 },
          { monsterId: 'giant_spider', weight: 32 },
          { monsterId: 'dragon', weight: 40 },
        ],
        announcement: 'A wave of sulfur sweeps the chamber — Dragons have entered! Stand diagonally!',
      },
      {
        startTime: 195,
        endTime: 9999,
        spawnInterval: 2.2,
        maxAlive: 52,
        weights: [
          { monsterId: 'cyclops', weight: 30 },
          { monsterId: 'giant_spider', weight: 35 },
          { monsterId: 'dragon', weight: 35 },
        ],
      },
    ],
  },
];

export function getFloorDef(floorNumber: number): FloorDef {
  return FLOORS[Math.min(floorNumber - 1, FLOORS.length - 1)]!;
}

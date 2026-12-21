import type { FloorDef } from './types';

export const FLOORS: FloorDef[] = [
  {
    id: 'sewers_catacombs',
    floorNumber: 1,
    name: 'Sewers & Catacombs',
    subtitle: 'Floor -1 — Beneath Ashgate Outskirts',
    widthTiles: 44,
    heightTiles: 34,
    tileSize: 32,
    durationSeconds: 190,
    ambientDarkness: 0.5,
    bossId: 'cinderlord',
    bossSpawnTime: 180,
    waves: [
      {
        startTime: 0,
        endTime: 30,
        spawnInterval: 1.15,
        maxAlive: 26,
        weights: [
          { monsterId: 'rat', weight: 52 },
          { monsterId: 'carrion_wyrm', weight: 32 },
          { monsterId: 'skeleton', weight: 16 },
        ],
        announcement: 'You descend into the damp Catacombs. Watch the narrow passages.',
      },
      {
        startTime: 30,
        endTime: 70,
        spawnInterval: 0.95,
        maxAlive: 38,
        weights: [
          { monsterId: 'carrion_wyrm', weight: 30 },
          { monsterId: 'skeleton', weight: 22 },
          { monsterId: 'minotaur_archer', weight: 28 },
          { monsterId: 'cyclops', weight: 20 },
        ],
        announcement: 'Minotaur Archers and Cyclops close in! Use stone pillars for cover!',
      },
      {
        startTime: 70,
        endTime: 120,
        spawnInterval: 0.9,
        maxAlive: 46,
        weights: [
          { monsterId: 'cyclops', weight: 30 },
          { monsterId: 'minotaur_archer', weight: 22 },
          { monsterId: 'dread_eye', weight: 24 },
          { monsterId: 'giant_spider', weight: 24 },
        ],
        announcement: 'Dread Eyes & Giant Spiders emerge! Guard your Mana and cure Poison!',
      },
      {
        startTime: 120,
        endTime: 180,
        spawnInterval: 0.92,
        maxAlive: 54,
        weights: [
          { monsterId: 'cyclops', weight: 18 },
          { monsterId: 'dread_eye', weight: 22 },
          { monsterId: 'giant_spider', weight: 25 },
          { monsterId: 'dragon', weight: 35 },
        ],
        announcement: 'A wave of sulfur sweeps the chamber — Dragons have entered! Stand diagonally!',
      },
      {
        startTime: 180,
        endTime: 9999,
        spawnInterval: 1.8,
        maxAlive: 58,
        weights: [
          { monsterId: 'minotaur_archer', weight: 20 },
          { monsterId: 'dread_eye', weight: 25 },
          { monsterId: 'giant_spider', weight: 25 },
          { monsterId: 'dragon', weight: 30 },
        ],
      },
    ],
  },
];

export function getFloorDef(floorNumber: number): FloorDef {
  return FLOORS[Math.min(floorNumber - 1, FLOORS.length - 1)]!;
}

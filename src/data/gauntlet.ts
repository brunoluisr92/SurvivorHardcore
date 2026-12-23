import type {
  AbyssalSealId,
  ChosenVocationId,
  Direction4,
  EquipmentSlot,
} from './types';
import { SeededRng } from '../sim/rng';
import type { InventoryStack } from '../sim/types';

export type GauntletTier = 'none' | 'bronze' | 'silver' | 'gold';

export interface GhostSample {
  /** Elapsed seconds on this run (sampled at 4 Hz) */
  t: number;
  x: number;
  y: number;
  facing: Direction4;
  floor: number;
}

export interface HauntedGhostTrail {
  id: string;
  heroName: string;
  vocationId: ChosenVocationId;
  score: number;
  tier: GauntletTier;
  /** True for curated deterministic Ashgate Pace-Setters */
  isPaceSetter?: boolean;
  /** True for the player's own prior attempt on today's seed */
  isPersonalBest?: boolean;
  diedAt?: { x: number; y: number; floor: number; killerName: string; t: number };
  samples: GhostSample[];
}

export interface GauntletLeaderboardEntry {
  id: string;
  dateKey: string;
  heroName: string;
  vocationId: ChosenVocationId;
  score: number;
  tier: GauntletTier;
  floorReached: number;
  kills: number;
  gold: number;
  elapsedSeconds: number;
  bossDefeated: boolean;
  createdAt: number;
  ghost?: HauntedGhostTrail;
}

export interface DailyGauntletSpec {
  dateKey: string;
  seed: number;
  seedCode: string;
  title: string;
  floorNumber: number;
  vocationId: ChosenVocationId;
  startingLevel: number;
  activeSeals: AbyssalSealId[];
  presetEquipment: Partial<Record<EquipmentSlot, string>>;
  presetBackpack: InventoryStack[];
}

export const GAUNTLET_TIERS: Array<{
  id: Exclude<GauntletTier, 'none'>;
  label: string;
  minScore: number;
  goldBounty: number;
  color: string;
}> = [
  { id: 'bronze', label: 'BRONZE', minScore: 1200, goldBounty: 150, color: '#d97706' },
  { id: 'silver', label: 'SILVER', minScore: 2600, goldBounty: 350, color: '#cbd5e1' },
  { id: 'gold', label: 'GOLD', minScore: 4500, goldBounty: 650, color: '#facc15' },
];

const GAUNTLET_TITLES = [
  'The Ashen Crucible',
  'Mausoleum of Echoes',
  'Trial of the Obsidian Spire',
  'Vigil of the Sunken Choir',
  'Bastion of Cracked Seals',
  'Oathbreaker’s Descent',
  'Sanctum of Hollow Bones',
  'Lanternless Gauntlet',
];

const PRESET_KITS: Record<
  ChosenVocationId,
  { equipment: Partial<Record<EquipmentSlot, string>>; backpack: InventoryStack[] }
> = {
  knight: {
    equipment: {
      weapon: 'serpent_sword',
      shield: 'dragon_shield',
      armor: 'knight_armor',
      ring: 'dwarven_ring',
    },
    backpack: [
      { itemId: 'strong_health_potion', count: 4 },
      { itemId: 'mana_potion', count: 4 },
      { itemId: 'rune_fireball', count: 3 },
      { itemId: 'rune_barrier', count: 3 },
    ],
  },
  sorcerer: {
    equipment: {
      weapon: 'wand_of_inferno',
      shield: 'tome_of_embers',
      armor: 'cinderweave_mantle',
      ring: 'energy_ring',
    },
    backpack: [
      { itemId: 'health_potion', count: 3 },
      { itemId: 'strong_mana_potion', count: 5 },
      { itemId: 'rune_frost_nova', count: 3 },
      { itemId: 'rune_barrier', count: 3 },
    ],
  },
  paladin: {
    equipment: {
      weapon: 'elven_crossbow',
      shield: 'barbed_quiver',
      armor: 'hawkeye_brigandine',
      boots: 'boots_of_haste',
      ring: 'time_ring',
    },
    backpack: [
      { itemId: 'strong_health_potion', count: 3 },
      { itemId: 'strong_mana_potion', count: 4 },
      { itemId: 'rune_death', count: 3 },
      { itemId: 'rune_barrier', count: 2 },
    ],
  },
  druid: {
    equipment: {
      weapon: 'glacial_rod',
      shield: 'blight_bone_totem',
      armor: 'thornbark_mantle',
      ring: 'dwarven_ring',
    },
    backpack: [
      { itemId: 'health_potion', count: 3 },
      { itemId: 'strong_mana_potion', count: 5 },
      { itemId: 'rune_fireball', count: 3 },
      { itemId: 'rune_vitality', count: 2 },
    ],
  },
};

export function getUtcDateKey(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousUtcDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) - 1));
  return getUtcDateKey(dt);
}

export function getMsUntilNextUtcReset(now = new Date()): number {
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
  );
  return Math.max(0, nextMidnight - now.getTime());
}

export function formatUtcCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function hashDateKey(dateKey: string): number {
  let h = 2166136261 >>> 0;
  const str = `ASHGATE_GAUNTLET_${dateKey}`;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 133742;
}

export function getDailyGauntletSpec(dateKey = getUtcDateKey()): DailyGauntletSpec {
  const seed = hashDateKey(dateKey);
  const rng = new SeededRng(seed);

  const vocOrder: ChosenVocationId[] = ['knight', 'sorcerer', 'paladin', 'druid'];
  // Use day-of-epoch rotation so consecutive days always cycle cleanly through all 4 Orders!
  const [y, m, d] = dateKey.split('-').map((n) => Number(n));
  const epochDays = Math.floor(Date.UTC(y || 2026, (m || 1) - 1, d || 1) / 86_400_000);
  const vocationId = vocOrder[((epochDays % 4) + 4) % 4]!;

  // Rotate starting biome across Floors -1..-3 so daily seeds feel varied yet fair at Lv.10
  const floorNumber = ((epochDays % 3) + 3) % 3 + 1;

  // Pick 1–2 fixed Abyssal Seals deterministically
  const sealPool: AbyssalSealId[] = [
    'seal_hunter',
    'seal_backspawn',
    'seal_siphoned_blood',
    'seal_enraged_sovereign',
    'seal_closing_dark',
  ];
  const firstSeal = sealPool[rng.int(0, sealPool.length - 1)]!;
  const activeSeals: AbyssalSealId[] = [firstSeal];
  if (rng.chance(0.65)) {
    const rest = sealPool.filter((s) => s !== firstSeal);
    activeSeals.push(rest[rng.int(0, rest.length - 1)]!);
  }

  const title = GAUNTLET_TITLES[rng.int(0, GAUNTLET_TITLES.length - 1)]!;
  const kit = PRESET_KITS[vocationId];
  const seedCode = `SG-${dateKey.replace(/-/g, '').slice(2)}-${(seed & 0xffff).toString(16).toUpperCase().padStart(4, '0')}`;

  return {
    dateKey,
    seed,
    seedCode,
    title,
    floorNumber,
    vocationId,
    startingLevel: 10,
    activeSeals,
    presetEquipment: { ...kit.equipment },
    presetBackpack: kit.backpack.map((s) => ({ ...s })),
  };
}

export function computeGauntletScore(stats: {
  kills: number;
  gold: number;
  floorNumber: number;
  startingFloor: number;
  bossDefeated: boolean;
  extracted: boolean;
  elapsedSeconds: number;
}): number {
  const floorsCleared =
    Math.max(0, stats.floorNumber - stats.startingFloor) + (stats.bossDefeated ? 1 : 0);
  const killPts = stats.kills * 18;
  const goldPts = Math.round(stats.gold * 2);
  const bossPts = stats.bossDefeated ? 2500 : 0;
  const floorPts = floorsCleared * 900;
  const extractPts = stats.extracted ? 600 : 0;
  const speedBonus = stats.bossDefeated
    ? Math.max(0, Math.round((240 - Math.min(240, stats.elapsedSeconds)) * 6))
    : 0;
  return Math.max(0, killPts + goldPts + bossPts + floorPts + extractPts + speedBonus);
}

export function getGauntletTierForScore(score: number): GauntletTier {
  if (score >= 4500) return 'gold';
  if (score >= 2600) return 'silver';
  if (score >= 1200) return 'bronze';
  return 'none';
}

export function getBountyDelta(prevTier: GauntletTier, nextTier: GauntletTier): number {
  const bountyOf = (t: GauntletTier) =>
    t === 'gold' ? 650 : t === 'silver' ? 350 : t === 'bronze' ? 150 : 0;
  return Math.max(0, bountyOf(nextTier) - bountyOf(prevTier));
}

/**
 * Generates 2 deterministic, corridor-navigating Ashgate Rival Pace-Setter Ghosts for today's seed.
 * Uses tactical figure-8 room waypoints, stutter-step cast pauses, and diagonal boss retreats
 * rather than synthetic wall-clipping circular orbits.
 */
export function buildPaceSetterGhosts(
  spec: DailyGauntletSpec,
  centerX: number,
  centerY: number,
): HauntedGhostTrail[] {
  const rng = new SeededRng(spec.seed ^ 0x51a7c3);

  const makeTacticalGhost = (
    id: string,
    heroName: string,
    tier: GauntletTier,
    score: number,
    durationSec: number,
    routeOffsets: Array<{ dx: number; dy: number; pauseSec?: number }>,
    speedPxPerSec: number,
    fallsAtEnd: boolean,
    killerName: string,
  ): HauntedGhostTrail => {
    const samples: GhostSample[] = [];
    const step = 0.5;
    let curX = centerX;
    let curY = centerY;
    let wpIdx = 0;
    let pauseRem = 0.4;
    let facing: Direction4 = 'right';

    for (let t = 0; t <= durationSec; t += step) {
      samples.push({
        t: Number(t.toFixed(2)),
        x: Math.round(curX),
        y: Math.round(curY),
        facing,
        floor: spec.floorNumber,
      });

      if (pauseRem > 0) {
        pauseRem = Math.max(0, pauseRem - step);
        continue;
      }

      const targetOffset = routeOffsets[wpIdx % routeOffsets.length]!;
      const tx = centerX + targetOffset.dx;
      const ty = centerY + targetOffset.dy;
      const dx = tx - curX;
      const dy = ty - curY;
      const dist = Math.hypot(dx, dy);
      const maxMove = speedPxPerSec * step;

      if (dist <= maxMove + 6) {
        curX = tx;
        curY = ty;
        pauseRem = targetOffset.pauseSec ?? (rng.chance(0.4) ? 0.5 : 0);
        wpIdx += 1;
      } else {
        // Subtle diagonal weave like real player kiting
        const perp = Math.sin(t * 1.4 + wpIdx) * 8;
        const nx = dx / dist;
        const ny = dy / dist;
        curX += nx * maxMove - ny * perp * 0.18;
        curY += ny * maxMove + nx * perp * 0.18;
        facing =
          Math.abs(nx) >= Math.abs(ny) ? (nx >= 0 ? 'right' : 'left') : ny >= 0 ? 'down' : 'up';
      }
    }

    return {
      id,
      heroName,
      vocationId: spec.vocationId,
      score,
      tier,
      isPaceSetter: true,
      diedAt: fallsAtEnd
        ? { x: Math.round(curX), y: Math.round(curY), floor: spec.floorNumber, killerName, t: durationSec }
        : undefined,
      samples,
    };
  };

  // Realistic cardinal corridor + corner room kiting routes (avoids central/pillar wall blocks)
  const bronzeRoute = [
    { dx: 0, dy: -120, pauseSec: 0.5 },
    { dx: 185, dy: -120 },
    { dx: 185, dy: 45, pauseSec: 0.8 },
    { dx: 40, dy: 140 },
    { dx: -175, dy: 140, pauseSec: 0.6 },
    { dx: -175, dy: -60 },
    { dx: -55, dy: -135 },
  ];

  const goldRoute = [
    { dx: -195, dy: 0 },
    { dx: -195, dy: -155, pauseSec: 0.4 },
    { dx: 0, dy: -165 },
    { dx: 205, dy: -155, pauseSec: 0.5 },
    { dx: 205, dy: 0 },
    { dx: 195, dy: 160, pauseSec: 0.4 },
    { dx: 0, dy: 165 },
    { dx: -205, dy: 155, pauseSec: 0.5 },
    { dx: -95, dy: 45 },
    { dx: 95, dy: -45, pauseSec: 0.6 },
  ];

  return [
    makeTacticalGhost(
      `pace_bronze_${spec.dateKey}`,
      'Bronze Echo',
      'bronze',
      1480,
      78,
      bronzeRoute,
      104,
      true,
      'Enraged Ambush',
    ),
    makeTacticalGhost(
      `pace_gold_${spec.dateKey}`,
      'Gold Champion',
      'gold',
      4820,
      195,
      goldRoute,
      128,
      false,
      '',
    ),
  ];
}

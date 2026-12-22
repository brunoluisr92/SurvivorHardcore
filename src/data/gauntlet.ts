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
      shield: 'spellbook_enlightenment',
      armor: 'spirit_cloak',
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
      armor: 'ranger_jerkin',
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
      shield: 'spellbook_enlightenment',
      armor: 'mossbound_robe',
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
  const sealPool: AbyssalSealId[] = ['tight_box', 'arcane_drought', 'pitch_black', 'blood_moon'];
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
 * Generates 2 deterministic Ashgate Rival Pace-Setter Ghosts for today's seed so even solo
 * or first-of-the-day players immediately see atmospheric Haunted Ghosts kiting the corridors!
 */
export function buildPaceSetterGhosts(
  spec: DailyGauntletSpec,
  centerX: number,
  centerY: number,
): HauntedGhostTrail[] {
  const rng = new SeededRng(spec.seed ^ 0x51a7c3);

  const makeOrbitGhost = (
    id: string,
    heroName: string,
    tier: GauntletTier,
    score: number,
    durationSec: number,
    radiusX: number,
    radiusY: number,
    dirSign: number,
    fallsAtEnd: boolean,
    killerName: string,
  ): HauntedGhostTrail => {
    const samples: GhostSample[] = [];
    const step = 0.5;
    const phase = rng.range(0, Math.PI * 2);
    let lastX = centerX;
    let lastY = centerY;
    for (let t = 0; t <= durationSec; t += step) {
      const ramp = Math.min(1, t / 6);
      const ang = phase + dirSign * (t * 0.24);
      const wobble = Math.sin(t * 0.75 + phase) * 28;
      const x = centerX + Math.cos(ang) * (radiusX + wobble) * ramp;
      const y = centerY + Math.sin(ang) * (radiusY + wobble * 0.65) * ramp;
      const dx = x - lastX;
      const dy = y - lastY;
      const facing: Direction4 =
        Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 'right' : 'left') : dy >= 0 ? 'down' : 'up';
      samples.push({
        t: Number(t.toFixed(2)),
        x: Math.round(x),
        y: Math.round(y),
        facing,
        floor: spec.floorNumber,
      });
      lastX = x;
      lastY = y;
    }
    return {
      id,
      heroName,
      vocationId: spec.vocationId,
      score,
      tier,
      isPaceSetter: true,
      diedAt: fallsAtEnd
        ? { x: Math.round(lastX), y: Math.round(lastY), floor: spec.floorNumber, killerName, t: durationSec }
        : undefined,
      samples,
    };
  };

  return [
    makeOrbitGhost(
      `pace_bronze_${spec.dateKey}`,
      'Bronze Echo',
      'bronze',
      1480,
      78,
      195,
      145,
      1,
      true,
      'Enraged Ambush',
    ),
    makeOrbitGhost(
      `pace_gold_${spec.dateKey}`,
      'Gold Champion',
      'gold',
      4820,
      195,
      250,
      180,
      -1,
      false,
      '',
    ),
  ];
}

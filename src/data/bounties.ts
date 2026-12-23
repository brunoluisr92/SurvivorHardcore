import type { FallenHeroGrave } from './graves';
import { getItemDef } from './items';

export type TempleEmoteId = 'cheer' | 'salute' | 'kneel' | 'toast';

export interface TempleEmoteDef {
  id: TempleEmoteId;
  label: string;
  command: string;
  badge: string;
  actionText: string;
}

export const TEMPLE_EMOTES: readonly TempleEmoteDef[] = [
  {
    id: 'salute',
    label: 'Salute',
    command: '/salute',
    badge: 'SALUTE',
    actionText: 'raises a steel salute to the Ashgate Banner.',
  },
  {
    id: 'cheer',
    label: 'Cheer',
    command: '/cheer',
    badge: 'VICTORY',
    actionText: 'lifts their blade in a fierce battle cheer!',
  },
  {
    id: 'kneel',
    label: 'Kneel',
    command: '/kneel',
    badge: 'VIGIL',
    actionText: 'kneels in silent vigil for the fallen.',
  },
  {
    id: 'toast',
    label: 'Toast',
    command: '/toast',
    badge: 'TOAST',
    actionText: 'raises a tarnished flask to surviving another descent.',
  },
] as const;

export function getEmoteDef(id: string): TempleEmoteDef | null {
  return TEMPLE_EMOTES.find((e) => e.id === id) ?? null;
}

export interface WeeklyWorldOathDef {
  weekKey: string;
  title: string;
  subtitle: string;
  metric: 'kills' | 'bosses' | 'consecrations';
  goal: number;
  rewardTitle: string;
  rewardCrestLabel: string;
  lore: string;
}

const WEEKLY_OATH_POOL: ReadonlyArray<Omit<WeeklyWorldOathDef, 'weekKey'>> = [
  {
    title: 'Purge of the Hollow Crypts',
    subtitle: 'Slay 2,500 Catacomb & Necropolis monsters collectively across Ashgate.',
    metric: 'kills',
    goal: 2500,
    rewardTitle: 'Crypt Purger',
    rewardCrestLabel: 'Iron Torch Crest',
    lore: 'The bones beneath Ashgate stir too loudly. Thin their ranks before the week turns.',
  },
  {
    title: 'The Ember Reckoning',
    subtitle: 'Topple 45 Raid Bosses collectively across all four Abyssal Floors.',
    metric: 'bosses',
    goal: 45,
    rewardTitle: 'Ember Breaker',
    rewardCrestLabel: 'Shattered Crown Crest',
    lore: 'Warden Vael tallies every fallen overlord. Break their reign before Sunday midnight UTC.',
  },
  {
    title: 'Vigil of the Unburied',
    subtitle: 'Slay 3,000 monsters across the Sunken Depths as a united Sanctuary.',
    metric: 'kills',
    goal: 3000,
    rewardTitle: 'Lantern Keeper',
    rewardCrestLabel: 'Gilded Vigil Crest',
    lore: 'Every torch carried into the dark buys the living another week of peace.',
  },
  {
    title: 'Sanctum Siege Oath',
    subtitle: 'Slay 50 Raid Bosses collectively across Ashgate Temple.',
    metric: 'bosses',
    goal: 50,
    rewardTitle: 'Abyssal Bane',
    rewardCrestLabel: 'Obsidian Seal Crest',
    lore: 'Prove to the Abyss that Ashgate steel never yields, even under the darkest Seals.',
  },
];

export function getIsoWeekKey(nowMs = Date.now()): string {
  const d = new Date(nowMs);
  const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getWeeklyWorldOath(nowMs = Date.now()): WeeklyWorldOathDef {
  const weekKey = getIsoWeekKey(nowMs);
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < weekKey.length; i++) {
    hash ^= weekKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const picked = WEEKLY_OATH_POOL[hash % WEEKLY_OATH_POOL.length]!;
  return {
    weekKey,
    ...picked,
  };
}

export interface RevengeBountyEntry {
  id: string;
  graveId: string;
  fallenHero: string;
  level: number;
  floorNumber: number;
  killerId: string;
  killerName: string;
  droppedItemName: string;
  bonusGold: number;
  bonusKarma: number;
  isLiveGrave: boolean;
}

const FALLBACK_BOUNTIES: RevengeBountyEntry[] = [
  {
    id: 'bounty_lore_1',
    graveId: 'lore_bounty_1',
    fallenHero: 'Sir Aldren',
    level: 14,
    floorNumber: 2,
    killerId: 'vampire',
    killerName: 'Elder Vampire',
    droppedItemName: 'Vampire Shield',
    bonusGold: 180,
    bonusKarma: 2,
    isLiveGrave: false,
  },
  {
    id: 'bounty_lore_2',
    graveId: 'lore_bounty_2',
    fallenHero: 'Mirella Ash',
    level: 17,
    floorNumber: 3,
    killerId: 'venom_wyvern',
    killerName: 'Venom Wyvern',
    droppedItemName: 'Fire Sword',
    bonusGold: 260,
    bonusKarma: 3,
    isLiveGrave: false,
  },
  {
    id: 'bounty_lore_3',
    graveId: 'lore_bounty_3',
    fallenHero: 'Dorian Ironhand',
    level: 21,
    floorNumber: 4,
    killerId: 'shadow_warlock',
    killerName: 'Shadow Warlock',
    droppedItemName: 'Runed Plate Armor',
    bonusGold: 340,
    bonusKarma: 4,
    isLiveGrave: false,
  },
];

export function buildRevengeBounties(graves: FallenHeroGrave[]): RevengeBountyEntry[] {
  const sorted = [...graves]
    .filter((g) => g.killerName.toLowerCase() !== 'abandonment')
    .sort((a, b) => b.level - a.level || b.floorNumber - a.floorNumber || b.createdAt - a.createdAt);

  const unique: FallenHeroGrave[] = [];
  const seenHeroes = new Set<string>();
  for (const g of sorted) {
    const k = g.heroName.trim().toLowerCase();
    if (seenHeroes.has(k)) continue;
    seenHeroes.add(k);
    unique.push(g);
    if (unique.length >= 3) break;
  }

  const liveEntries: RevengeBountyEntry[] = unique.map((g) => ({
    id: `bounty_${g.id}`,
    graveId: g.id,
    fallenHero: g.heroName,
    level: g.level,
    floorNumber: g.floorNumber,
    killerId: g.killerId,
    killerName: g.killerName,
    droppedItemName: getItemDef(g.droppedItemId)?.name ?? 'Fallen Relic',
    bonusGold: Math.min(450, 90 + g.floorNumber * 65 + Math.floor(g.level * 5)),
    bonusKarma: Math.min(5, 1 + g.floorNumber),
    isLiveGrave: true,
  }));

  if (liveEntries.length >= 3) return liveEntries;
  return [...liveEntries, ...FALLBACK_BOUNTIES.slice(0, 3 - liveEntries.length)];
}

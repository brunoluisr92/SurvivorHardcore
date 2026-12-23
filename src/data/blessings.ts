import type { BlessingId, VocationId } from './types';

export interface BlessingDef {
  id: BlessingId;
  name: string;
  cost: number;
  accentColor: string;
  shortLabel: string;
  description: string;
}

export const PROMOTION_COST = 800;

export const PROMOTION_PASSIVES: Record<VocationId, { title: string; bonus: string }> = {
  adventurer: {
    title: 'Novice Adventurer',
    bonus: 'Reach Level 8 to awaken your permanent Vocation (Knight, Sorcerer, Paladin, or Druid) at the Oracle!',
  },
  knight: {
    title: 'Elite Knight',
    bonus: '+35% HP/MP regen • Blocks up to 3 simultaneous attackers before Shield Break!',
  },
  sorcerer: {
    title: 'Master Sorcerer',
    bonus: '+35% HP/MP regen • -15% spell exhaustion & cooldown recovery!',
  },
  paladin: {
    title: 'Royal Paladin',
    bonus: '+35% HP/MP regen • +20% weapon range & +12% Critical Strike chance (1.6x damage)!',
  },
  druid: {
    title: 'Elder Druid',
    bonus: '+35% HP/MP regen • +12% Frost/Nature spell power & Briar Walls mend HP on enemy contact.',
  },
};

export const BLESSINGS: Record<BlessingId, BlessingDef> = {
  preservation: {
    id: 'preservation',
    name: 'Blessing of Preservation',
    cost: 240,
    accentColor: '#f0c75e',
    shortLabel: 'PRESERVE',
    description:
      'Prevents the 10% XP setback on Hardcore death AND rescues 50% of unbanked Gold + equipped Weapon into your Iron Vault (consumed on death).',
  },
  phoenix: {
    id: 'phoenix',
    name: 'Blessing of the Phoenix',
    cost: 900,
    accentColor: '#f97316',
    shortLabel: 'PHOENIX',
    description:
      '+15% Max HP, prevents 10% XP loss on death, plus a 1-time Cheat-Death Spark: survive a lethal hit at 25% HP (1.0s invuln), dropping 50% of unbanked Gold.',
  },
  wisdom: {
    id: 'wisdom',
    name: 'Blessing of Wisdom',
    cost: 180,
    accentColor: '#38bdf8',
    shortLabel: 'WISDOM',
    description:
      '+25% XP earned, +25% faster skill training, and prevents the 10% XP setback on Hardcore death (consumed on death).',
  },
};

export const BLESSING_LIST: BlessingDef[] = [
  BLESSINGS.preservation,
  BLESSINGS.phoenix,
  BLESSINGS.wisdom,
];

/** Baseline starting level when entering an unlocked deep floor via Sanctuary Waypoint */
export function getWaypointStartLevel(floorNumber: number): number {
  if (floorNumber >= 4) return 9;
  if (floorNumber === 3) return 7;
  if (floorNumber === 2) return 5;
  return 1;
}

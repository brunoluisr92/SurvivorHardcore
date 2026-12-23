import type { EquipmentSlot, RelicSetDef, RelicSetId } from './types';

export const RELIC_SETS: Record<RelicSetId, RelicSetDef> = {
  dragonscale_vanguard: {
    id: 'dragonscale_vanguard',
    name: 'Dragonscale Vanguard',
    accentColor: '#f97316',
    pieceIds: ['fire_sword', 'runed_plate_armor', 'dragon_shield', 'dragon_scale_mail'],
    bonus2pcLabel: '+20% Fire Resist & +14% Melee & Cleave Damage',
  },
  sovereign_of_night: {
    id: 'sovereign_of_night',
    name: 'Sovereign of Night',
    accentColor: '#c084fc',
    pieceIds: ['vampire_shield', 'abyssal_blade', 'stealth_ring'],
    bonus2pcLabel: '+10% Crit Chance, +10% Crit Life Leech & +16 Speed',
  },
  tempest_archmage: {
    id: 'tempest_archmage',
    name: 'Tempest Archmage',
    accentColor: '#38bdf8',
    pieceIds: ['scepter_of_storms', 'wand_of_inferno', 'frostspire_rod', 'energy_ring', 'whispering_boots'],
    bonus2pcLabel: '-15% Spell Mana Costs & +14% Energy / Ice Damage',
  },
  windwalker_ranger: {
    id: 'windwalker_ranger',
    name: 'Windwalker Ranger',
    accentColor: '#facc15',
    pieceIds: ['boots_of_haste', 'elven_crossbow', 'infernal_arbalest', 'time_ring'],
    bonus2pcLabel: '+15% Critical Strike Chance & +20% Attack Range',
  },
};

export const RELIC_SET_LIST: RelicSetDef[] = [
  RELIC_SETS.dragonscale_vanguard,
  RELIC_SETS.sovereign_of_night,
  RELIC_SETS.tempest_archmage,
  RELIC_SETS.windwalker_ranger,
];

export function getItemRelicSet(itemId: string): RelicSetDef | undefined {
  return RELIC_SET_LIST.find((s) => s.pieceIds.includes(itemId));
}

export function countEquippedSetPieces(
  equipment: Partial<Record<EquipmentSlot, string>>,
  setId: RelicSetId,
): number {
  const def = RELIC_SETS[setId];
  const equippedIds = new Set(Object.values(equipment).filter((v): v is string => Boolean(v)));
  let count = 0;
  for (const pid of def.pieceIds) {
    if (equippedIds.has(pid)) count += 1;
  }
  return count;
}

export function getActiveRelicSets(
  equipment: Partial<Record<EquipmentSlot, string>>,
): RelicSetId[] {
  const active: RelicSetId[] = [];
  for (const def of RELIC_SET_LIST) {
    if (countEquippedSetPieces(equipment, def.id) >= 2) {
      active.push(def.id);
    }
  }
  return active;
}

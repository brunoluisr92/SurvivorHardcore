import { SeededRng } from '../sim/rng';
import { getItemDef, ITEMS } from './items';

export const SMUGGLER_REROLL_COST = 250;
export const CODEX_CRAFT_GOLD_COST = 600;
export const CODEX_CRAFT_DUST_COST = 90;
export const SOUL_ANCHOR_EMBER_COST = 1;
export const SOUL_ANCHOR_DUST_COST = 40;
export const KARMA_REROLL_TOKEN_COST = 3;

const SMUGGLER_POOL_BY_FLOOR: ReadonlyArray<{ itemId: string; minFloor: number; price: number }> = [
  { itemId: 'dwarven_ring', minFloor: 1, price: 210 },
  { itemId: 'time_ring', minFloor: 1, price: 320 },
  { itemId: 'energy_ring', minFloor: 1, price: 360 },
  { itemId: 'serpent_sword', minFloor: 1, price: 420 },
  { itemId: 'hunting_bow', minFloor: 1, price: 410 },
  { itemId: 'knight_armor', minFloor: 1, price: 540 },
  { itemId: 'cinderweave_mantle', minFloor: 1, price: 440 },
  { itemId: 'hawkeye_brigandine', minFloor: 1, price: 540 },
  { itemId: 'thornbark_mantle', minFloor: 1, price: 540 },
  { itemId: 'barbed_quiver', minFloor: 1, price: 520 },
  { itemId: 'tome_of_embers', minFloor: 1, price: 580 },
  { itemId: 'blight_bone_totem', minFloor: 1, price: 560 },
  { itemId: 'dragon_shield', minFloor: 1, price: 620 },
  { itemId: 'elven_crossbow', minFloor: 1, price: 640 },
  { itemId: 'wand_of_inferno', minFloor: 2, price: 760 },
  { itemId: 'glacial_rod', minFloor: 2, price: 760 },
  { itemId: 'vampire_shield', minFloor: 2, price: 890 },
  { itemId: 'fire_sword', minFloor: 2, price: 920 },
  { itemId: 'codex_of_the_tempest', minFloor: 2, price: 1080 },
  { itemId: 'sanctified_bolt_case', minFloor: 2, price: 1060 },
  { itemId: 'heartwood_chalice', minFloor: 2, price: 1080 },
  { itemId: 'stormcaller_vestments', minFloor: 2, price: 1120 },
  { itemId: 'seraphim_scale_mail', minFloor: 2, price: 1180 },
  { itemId: 'glacierhide_coat', minFloor: 2, price: 1140 },
  { itemId: 'might_ring', minFloor: 2, price: 520 },
  { itemId: 'stealth_ring', minFloor: 2, price: 580 },
  { itemId: 'boots_of_haste', minFloor: 2, price: 1150 },
  { itemId: 'dragon_scale_mail', minFloor: 3, price: 1450 },
  { itemId: 'aegis_greatshield', minFloor: 3, price: 1580 },
  { itemId: 'infernal_arbalest', minFloor: 3, price: 1620 },
  { itemId: 'scepter_of_storms', minFloor: 3, price: 1640 },
  { itemId: 'frostspire_rod', minFloor: 3, price: 1640 },
  { itemId: 'starfall_quiver', minFloor: 3, price: 1760 },
  { itemId: 'voidsilk_archrobe', minFloor: 3, price: 1820 },
  { itemId: 'valkyrie_cuirass', minFloor: 3, price: 1840 },
  { itemId: 'elderwood_shroud', minFloor: 3, price: 1820 },
  { itemId: 'runed_plate_armor', minFloor: 4, price: 1950 },
  { itemId: 'abyssal_blade', minFloor: 4, price: 2100 },
  { itemId: 'whispering_boots', minFloor: 4, price: 1850 },
  // 12 Build-Defining Class Uniques (Floor 3–4 Smuggler lottery!)
  { itemId: 'thornbound_demonplate', minFloor: 3, price: 2250 },
  { itemId: 'executioners_cleaver', minFloor: 3, price: 2300 },
  { itemId: 'bastion_of_the_martyr', minFloor: 3, price: 2200 },
  { itemId: 'inferno_spellblade', minFloor: 3, price: 2300 },
  { itemId: 'grimoire_of_blood_oaths', minFloor: 3, price: 2250 },
  { itemId: 'mantle_of_chain_conduit', minFloor: 3, price: 2250 },
  { itemId: 'whispering_caltrop_quiver', minFloor: 3, price: 2250 },
  { itemId: 'dawnbreaker_spear', minFloor: 3, price: 2300 },
  { itemId: 'inquisitors_aegis_buckler', minFloor: 3, price: 2200 },
  { itemId: 'rod_of_the_blighted_grove', minFloor: 3, price: 2300 },
  { itemId: 'shroud_of_the_plaguewalker', minFloor: 3, price: 2250 },
  { itemId: 'chalice_of_eternal_winter', minFloor: 3, price: 2250 },
];

export interface SmugglerOffer {
  slotKey: string;
  itemId: string;
  price: number;
}

export function getSmugglerOffers(smugglerSeed: number, unlockedMaxFloor: number): SmugglerOffer[] {
  const safeFloor = Math.max(1, Math.min(4, Math.floor(unlockedMaxFloor || 1)));
  const eligible = SMUGGLER_POOL_BY_FLOOR.filter(
    (entry) => entry.minFloor <= safeFloor && Boolean(getItemDef(entry.itemId)),
  );
  const rng = new SeededRng((smugglerSeed || 1) * 7919 + safeFloor * 131);
  const pool = [...eligible];
  const offers: SmugglerOffer[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = rng.int(0, pool.length - 1);
    const picked = pool.splice(idx, 1)[0]!;
    offers.push({
      slotKey: `s${smugglerSeed}_${i}_${picked.itemId}`,
      itemId: picked.itemId,
      price: picked.price,
    });
  }
  return offers;
}

/**
 * Returns all Rare/Epic/Legendary equipment IDs eligible for Unowned Codex Relic Crafting
 * (excluding starter gear & Amulet of Loss).
 */
export function getUnownedCodexRelics(discoveredRelics: string[]): string[] {
  const owned = new Set(discoveredRelics);
  return Object.values(ITEMS)
    .filter(
      (item) =>
        item.category === 'equipment' &&
        item.id !== 'amulet_of_loss' &&
        (item.rarity === 'rare' || item.rarity === 'epic' || item.rarity === 'legendary') &&
        !owned.has(item.id),
    )
    .map((item) => item.id);
}

export interface AbyssalContractDef {
  id: string;
  title: string;
  description: string;
  targetCount: number;
  rewardGold: number;
  rewardDust: number;
  rewardEmbers: number;
  checkProgress: (bestiaryKills: Record<string, number>, runHistoryCount: number, karma: number) => number;
}

export const ABYSSAL_CONTRACTS: readonly AbyssalContractDef[] = [
  {
    id: 'contract_undead_purge',
    title: 'Purge the Crypts',
    description: 'Slay 40 Skeletons, Vampires, Necromancers, or Banshees across your expeditions.',
    targetCount: 40,
    rewardGold: 320,
    rewardDust: 65,
    rewardEmbers: 0,
    checkProgress: (kills) =>
      (kills.skeleton ?? 0) + (kills.vampire ?? 0) + (kills.necromancer ?? 0) + (kills.banshee ?? 0),
  },
  {
    id: 'contract_dragon_hunt',
    title: 'Scales of Fire',
    description: 'Slay 12 Dragons, Venom Wyverns, or Magma Elementals.',
    targetCount: 12,
    rewardGold: 480,
    rewardDust: 85,
    rewardEmbers: 1,
    checkProgress: (kills) =>
      (kills.dragon ?? 0) + (kills.venom_wyvern ?? 0) + (kills.magma_elemental ?? 0),
  },
  {
    id: 'contract_gravekeeper',
    title: 'Oath of the Gravekeeper',
    description: 'Reach 5 Consecration Karma by honoring Fallen Hero Tombstones.',
    targetCount: 5,
    rewardGold: 260,
    rewardDust: 75,
    rewardEmbers: 1,
    checkProgress: (_kills, _runs, karma) => karma,
  },
  {
    id: 'contract_veteran_delver',
    title: 'Hardened Survivor',
    description: 'Complete 5 recorded Catacombs or Abyss expeditions.',
    targetCount: 5,
    rewardGold: 350,
    rewardDust: 55,
    rewardEmbers: 0,
    checkProgress: (_kills, runs) => runs,
  },
] as const;

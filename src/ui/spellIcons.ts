/**
 * Maps every Spell, Rune, Potion, Food, and Equipment item ID to its icon.
 * All Depot Vault, Merchant Aldric, Equipment, Backpack, Potions, Runes, and Loot
 * items now use transparent, anti-aliased HD-2D artwork under `/assets/items/` & `/assets/loot/`
 * (zero opaque black-square icon backgrounds!).
 */
export function getActionIconUrl(actionId: string): string {
  if (actionId === 'adventurer_strike') return '/assets/spells/front_sweep.png';
  if (actionId === 'adventurer_mend') return '/assets/spells/wound_mend.png';
  if (actionId === 'use_hp_potion') return '/assets/loot/drop_hp_potion.png';
  if (actionId === 'use_mp_potion') return '/assets/loot/drop_mp_potion.png';
  if (actionId === 'rune_death') return '/assets/loot/drop_rune_death.png';
  if (actionId === 'rune_fireball') return '/assets/loot/drop_rune_fire.png';
  if (actionId === 'rune_barrier') return '/assets/items/rune_barrier.png';
  if (actionId === 'rune_frost_nova') return '/assets/items/rune_frost_nova.png';
  if (actionId === 'rune_vitality') return '/assets/items/rune_vitality.png';
  if (actionId === 'quick_swap_ring') return '/assets/items/time_ring.png';
  return `/assets/spells/${actionId}.png`;
}

const ITEM_ICON_MAP: Record<string, string> = {
  // Rookgaard Adventurer Starters
  short_sword: '/assets/items/sword_steel.png',
  wooden_buckler: '/assets/items/shield_iron.png',
  leather_tunic: '/assets/items/ranger_jerkin.png',

  // Weapons
  spike_sword: '/assets/items/sword_steel.png',
  serpent_sword: '/assets/items/serpent_sword.png',
  fire_sword: '/assets/items/sword_fire.png',
  abyssal_blade: '/assets/items/abyssal_blade.png',
  wand_of_vortex: '/assets/items/wand_arcane.png',
  wand_of_inferno: '/assets/items/wand_arcane.png',
  scepter_of_storms: '/assets/items/scepter_of_storms.png',
  hunting_spear: '/assets/items/hunting_spear.png',
  hunting_bow: '/assets/items/hunting_bow.png',
  elven_crossbow: '/assets/items/hunting_bow.png',
  infernal_arbalest: '/assets/items/infernal_arbalest.png',
  hailstorm_rod: '/assets/items/hailstorm_rod.png',
  glacial_rod: '/assets/items/hailstorm_rod.png',
  frostspire_rod: '/assets/items/frostspire_rod.png',

  // Shields / Offhands
  dwarven_shield: '/assets/items/shield_iron.png',
  dragon_shield: '/assets/items/dragon_shield.png',
  vampire_shield: '/assets/items/vampire_shield.png',
  aegis_greatshield: '/assets/items/aegis_greatshield.png',
  spellbook_enlightenment: '/assets/items/spellbook.png',

  // Armor & Boots
  plate_armor: '/assets/items/armor_plate.png',
  knight_armor: '/assets/items/armor_plate.png',
  dragon_scale_mail: '/assets/items/runed_plate_armor.png',
  runed_plate_armor: '/assets/items/runed_plate_armor.png',
  spirit_cloak: '/assets/items/mage_robes.png',
  ranger_jerkin: '/assets/items/ranger_jerkin.png',
  mossbound_robe: '/assets/items/mossbound_robe.png',
  boots_of_haste: '/assets/items/boots_haste.png',
  whispering_boots: '/assets/items/whispering_boots.png',

  // Rings & Amulets
  time_ring: '/assets/items/time_ring.png',
  might_ring: '/assets/items/might_ring.png',
  energy_ring: '/assets/items/energy_ring.png',
  dwarven_ring: '/assets/items/dwarven_ring.png',
  stealth_ring: '/assets/items/stealth_ring.png',
  amulet_of_loss: '/assets/items/amulet_of_loss.png',

  // Potions & Food
  health_potion: '/assets/loot/drop_hp_potion.png',
  strong_health_potion: '/assets/items/strong_hp_potion.png',
  mana_potion: '/assets/loot/drop_mp_potion.png',
  strong_mana_potion: '/assets/items/strong_mp_potion.png',
  cheese: '/assets/loot/loot_meat.png',
  meat: '/assets/loot/loot_meat.png',
  ham: '/assets/loot/loot_meat.png',
  dragon_ham: '/assets/items/dragon_ham.png',

  // Runes
  rune_death: '/assets/loot/drop_rune_death.png',
  rune_fireball: '/assets/loot/drop_rune_fire.png',
  rune_barrier: '/assets/items/rune_barrier.png',
  rune_frost_nova: '/assets/items/rune_frost_nova.png',
  rune_vitality: '/assets/items/rune_vitality.png',
  gold: '/assets/loot/loot_gold.png',
};

export function getItemIconUrl(itemId: string): string {
  return ITEM_ICON_MAP[itemId] ?? '/assets/loot/loot_bag.png';
}

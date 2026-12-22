/**
 * Maps every Spell, Rune, Potion, Food, and Equipment item ID to its
 * AI-generated crisp 48x48 pixel-art icon under `/assets/icons/` or `/assets/loot/`.
 */
export function getActionIconUrl(actionId: string): string {
  if (actionId === 'adventurer_strike') return '/assets/icons/front_sweep.png';
  if (actionId === 'adventurer_mend') return '/assets/icons/wound_mend.png';
  return `/assets/icons/${actionId}.png`;
}

const ITEM_ICON_MAP: Record<string, string> = {
  // Rookgaard Adventurer Starters
  short_sword: '/assets/icons/sword_steel.png',
  wooden_buckler: '/assets/icons/iron_guard.png',
  leather_tunic: '/assets/icons/ranger_jerkin.png',

  // Weapons
  spike_sword: '/assets/icons/sword_steel.png',
  serpent_sword: '/assets/icons/sword_steel.png',
  fire_sword: '/assets/icons/sword_fire.png',
  abyssal_blade: '/assets/icons/abyssal_blade.png',
  wand_of_vortex: '/assets/icons/wand_arcane.png',
  wand_of_inferno: '/assets/icons/wand_arcane.png',
  scepter_of_storms: '/assets/icons/scepter_of_storms.png',
  hunting_spear: '/assets/icons/spirit_lance.png',
  hunting_bow: '/assets/icons/hunting_bow.png',
  elven_crossbow: '/assets/icons/hunting_bow.png',
  infernal_arbalest: '/assets/icons/infernal_arbalest.png',
  hailstorm_rod: '/assets/icons/hailstorm_rod.png',
  glacial_rod: '/assets/icons/hailstorm_rod.png',
  frostspire_rod: '/assets/icons/frostspire_rod.png',

  // Shields / Offhands
  dwarven_shield: '/assets/icons/iron_guard.png',
  dragon_shield: '/assets/icons/shield_iron.png',
  vampire_shield: '/assets/icons/vampire_shield.png',
  aegis_greatshield: '/assets/icons/aegis_greatshield.png',
  spellbook_enlightenment: '/assets/icons/arcane_shield.png',

  // Armor & Boots
  plate_armor: '/assets/icons/armor_plate.png',
  knight_armor: '/assets/icons/armor_plate.png',
  dragon_scale_mail: '/assets/icons/armor_plate.png',
  runed_plate_armor: '/assets/icons/runed_plate_armor.png',
  spirit_cloak: '/assets/icons/cloak_mage.png',
  ranger_jerkin: '/assets/icons/ranger_jerkin.png',
  mossbound_robe: '/assets/icons/mossbound_robe.png',
  boots_of_haste: '/assets/icons/boots_haste.png',
  whispering_boots: '/assets/icons/whispering_boots.png',

  // Rings & Amulets
  time_ring: '/assets/icons/quick_swap_ring.png',
  might_ring: '/assets/icons/quick_swap_ring.png',
  energy_ring: '/assets/icons/quick_swap_ring.png',
  dwarven_ring: '/assets/icons/quick_swap_ring.png',
  stealth_ring: '/assets/icons/stealth_ring.png',
  amulet_of_loss: '/assets/icons/amulet_loss.png',

  // Potions & Food
  health_potion: '/assets/icons/use_hp_potion.png',
  strong_health_potion: '/assets/icons/use_hp_potion.png',
  mana_potion: '/assets/icons/use_mp_potion.png',
  strong_mana_potion: '/assets/icons/use_mp_potion.png',
  cheese: '/assets/loot/loot_meat.png',
  meat: '/assets/loot/loot_meat.png',
  ham: '/assets/loot/loot_meat.png',
  dragon_ham: '/assets/loot/loot_meat.png',

  // Runes
  rune_death: '/assets/icons/rune_death.png',
  rune_fireball: '/assets/icons/rune_fireball.png',
  rune_barrier: '/assets/icons/rune_barrier.png',
  rune_frost_nova: '/assets/icons/rune_frost_nova.png',
  rune_vitality: '/assets/icons/rune_vitality.png',
  gold: '/assets/loot/loot_gold.png',
};

export function getItemIconUrl(itemId: string): string {
  return ITEM_ICON_MAP[itemId] ?? '/assets/loot/loot_bag.png';
}

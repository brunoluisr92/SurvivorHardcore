/**
 * Maps every Spell, Rune, Potion, Food, and Equipment item ID to its
 * AI-generated crisp 48x48 pixel-art icon under `/assets/icons/` or `/assets/loot/`.
 */
export function getActionIconUrl(actionId: string): string {
  return `/assets/icons/${actionId}.png`;
}

const ITEM_ICON_MAP: Record<string, string> = {
  // Weapons
  spike_sword: '/assets/icons/sword_steel.png',
  serpent_sword: '/assets/icons/sword_steel.png',
  fire_sword: '/assets/icons/sword_fire.png',
  wand_of_vortex: '/assets/icons/wand_arcane.png',
  wand_of_inferno: '/assets/icons/wand_arcane.png',
  hunting_spear: '/assets/icons/spirit_lance.png',
  hunting_bow: '/assets/icons/hunting_bow.png',
  elven_crossbow: '/assets/icons/hunting_bow.png',
  hailstorm_rod: '/assets/icons/hailstorm_rod.png',
  glacial_rod: '/assets/icons/hailstorm_rod.png',

  // Shields / Offhands
  dwarven_shield: '/assets/icons/iron_guard.png',
  dragon_shield: '/assets/icons/shield_iron.png',
  spellbook_enlightenment: '/assets/icons/arcane_shield.png',

  // Armor & Boots
  plate_armor: '/assets/icons/armor_plate.png',
  knight_armor: '/assets/icons/armor_plate.png',
  dragon_scale_mail: '/assets/icons/armor_plate.png',
  spirit_cloak: '/assets/icons/cloak_mage.png',
  ranger_jerkin: '/assets/icons/ranger_jerkin.png',
  mossbound_robe: '/assets/icons/mossbound_robe.png',
  boots_of_haste: '/assets/icons/boots_haste.png',

  // Rings & Amulets
  time_ring: '/assets/icons/quick_swap_ring.png',
  might_ring: '/assets/icons/quick_swap_ring.png',
  energy_ring: '/assets/icons/quick_swap_ring.png',
  dwarven_ring: '/assets/icons/quick_swap_ring.png',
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
  gold: '/assets/loot/loot_gold.png',
};

export function getItemIconUrl(itemId: string): string {
  return ITEM_ICON_MAP[itemId] ?? '/assets/loot/loot_bag.png';
}

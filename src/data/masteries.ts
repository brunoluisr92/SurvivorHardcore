import type { ChosenVocationId, VocationId } from './types';

export type MasteryTierLevel = 12 | 16 | 20;

export interface VocationMasteryDef {
  id: string;
  vocationId: ChosenVocationId;
  tier: MasteryTierLevel;
  name: string;
  tagline: string;
  description: string;
  accentColor: string;
  effects: {
    attackDamageMult?: number;
    spellDamageMult?: number;
    critBonus?: number;
    maxHpBonus?: number;
    maxManaBonus?: number;
    armorBonus?: number;
    shieldDefBonus?: number;
    speedBonus?: number;
    cooldownReduction?: number;
    manaCostMult?: number;
    lifestealBonus?: number;
    healMult?: number;
    maxShieldTargetsBonus?: number;
    runePowerMult?: number;
    resistanceShred?: number;
    bossDamageMult?: number;
  };
}

export const VOCATION_MASTERIES: readonly VocationMasteryDef[] = [
  // ================= KNIGHT =================
  {
    id: 'kni_12_bulwark',
    vocationId: 'knight',
    tier: 12,
    name: 'Iron Bastion',
    tagline: '+1 Shield Target • +8 Shield DEF',
    description: 'Block 1 additional surrounding attacker per cycle before Shield Break and gain +8 Shield Defense.',
    accentColor: '#93c5fd',
    effects: { maxShieldTargetsBonus: 1, shieldDefBonus: 8 },
  },
  {
    id: 'kni_12_cleaver',
    vocationId: 'knight',
    tier: 12,
    name: 'Bloodsteel Edge',
    tagline: '+16% Melee DMG • +4% Leech',
    description: 'Heavy swings carve deeper (+16% Physical & Cleave damage) and siphon 4% life on melee hits.',
    accentColor: '#f87171',
    effects: { attackDamageMult: 0.16, lifestealBonus: 0.04 },
  },
  {
    id: 'kni_16_juggernaut',
    vocationId: 'knight',
    tier: 16,
    name: 'Catacomb Juggernaut',
    tagline: '+140 Max HP • +6 Armor',
    description: 'Tempered vanguard physique grants +140 Max HP and +6 flat Armor against swarm chip damage.',
    accentColor: '#e2e8f0',
    effects: { maxHpBonus: 140, armorBonus: 6 },
  },
  {
    id: 'kni_16_warlord',
    vocationId: 'knight',
    tier: 16,
    name: 'Warlord Cadence',
    tagline: '-16% Cooldowns • +10 SPD',
    description: 'Tightens Cleave, Iron Guard, and Haste cooldowns by 16% and grants +10 Movement Speed.',
    accentColor: '#facc15',
    effects: { cooldownReduction: 0.16, speedBonus: 10 },
  },
  {
    id: 'kni_20_slayer',
    vocationId: 'knight',
    tier: 20,
    name: 'Dragonslayer Oath',
    tagline: '+28% Boss/Elite DMG • +12% Crit',
    description: 'Sworn nemesis of Floor Overlords: +28% damage vs Raid Bosses & Elites and +12% Crit Chance.',
    accentColor: '#fb923c',
    effects: { bossDamageMult: 0.28, critBonus: 0.12 },
  },
  {
    id: 'kni_20_undying',
    vocationId: 'knight',
    tier: 20,
    name: 'Undying Vanguard',
    tagline: '+30% Spell Heal • +15% Potions • +100 HP • +4% Leech',
    description: 'Wound Mend heals 30% stronger and potions restore +15% more, paired with +100 Max HP and +4% melee life leech.',
    accentColor: '#4ade80',
    effects: { healMult: 0.3, maxHpBonus: 100, lifestealBonus: 0.04 },
  },

  // ================= SORCERER =================
  {
    id: 'sor_12_scorch',
    vocationId: 'sorcerer',
    tier: 12,
    name: 'Pyre Penetration',
    tagline: '+15% Resist Shred • +12% Spell DMG',
    description: 'Incinerates elemental wards, piercing 15% of enemy Fire/Energy resistance with +12% Spell Power.',
    accentColor: '#fb923c',
    effects: { resistanceShred: 0.15, spellDamageMult: 0.12 },
  },
  {
    id: 'sor_12_reservoir',
    vocationId: 'sorcerer',
    tier: 12,
    name: 'Arcane Reservoir',
    tagline: '+140 Max MP • -14% Mana Costs',
    description: 'Deepens your Mana Shield pool by +140 Max MP while trimming all spell mana costs by 14%.',
    accentColor: '#60a5fa',
    effects: { maxManaBonus: 140, manaCostMult: -0.14 },
  },
  {
    id: 'sor_16_tempest',
    vocationId: 'sorcerer',
    tier: 16,
    name: 'Stormcaller Tempo',
    tagline: '-16% Cooldowns • +10% Crit',
    description: 'Accelerates Fire Wave, Lightning Beam, and Sky Tempest recovery by 16% with +10% Spell Crit.',
    accentColor: '#38bdf8',
    effects: { cooldownReduction: 0.16, critBonus: 0.1 },
  },
  {
    id: 'sor_16_runemaster',
    vocationId: 'sorcerer',
    tier: 16,
    name: 'Abyssal Runemaster',
    tagline: '+30% Rune Power • +80 Max MP',
    description: 'Death, Fireball, and Frost Nova Runes deal +30% bonus damage alongside +80 Max MP.',
    accentColor: '#c084fc',
    effects: { runePowerMult: 0.3, maxManaBonus: 80 },
  },
  {
    id: 'sor_20_archmage',
    vocationId: 'sorcerer',
    tier: 20,
    name: 'Cataclysm Archmage',
    tagline: '+24% Spell DMG • +22% Boss DMG',
    description: 'Unleashes catastrophic endgame spell scaling: +24% Spell Power and +22% Boss/Elite damage.',
    accentColor: '#facc15',
    effects: { spellDamageMult: 0.24, bossDamageMult: 0.22 },
  },
  {
    id: 'sor_20_aegis',
    vocationId: 'sorcerer',
    tier: 20,
    name: 'Astral Aegis',
    tagline: '+200 Max MP • +14 SPD • +20% Heal',
    description: 'Hardcore survival mastery: +200 Max MP buffer, +14 Movement Speed, and +20% Healing strength.',
    accentColor: '#86efac',
    effects: { maxManaBonus: 200, speedBonus: 14, healMult: 0.2 },
  },

  // ================= PALADIN =================
  {
    id: 'pal_12_deadeye',
    vocationId: 'paladin',
    tier: 12,
    name: 'Sanctified Deadeye',
    tagline: '+14% Crit • +12% Ranged DMG',
    description: 'Sharpened bolt discipline grants +14% Critical Strike Chance and +12% Weapon/Arrow damage.',
    accentColor: '#facc15',
    effects: { critBonus: 0.14, attackDamageMult: 0.12 },
  },
  {
    id: 'pal_12_skirmisher',
    vocationId: 'paladin',
    tier: 12,
    name: 'Windstrider Kite',
    tagline: '+18 SPD • -12% Cooldowns',
    description: 'Outpace every pack in the Catacombs with +18 Movement Speed and 12% faster spell cooldowns.',
    accentColor: '#38bdf8',
    effects: { speedBonus: 18, cooldownReduction: 0.12 },
  },
  {
    id: 'pal_16_inquisitor',
    vocationId: 'paladin',
    tier: 16,
    name: 'Inquisitor Judgment',
    tagline: '+18% Resist Shred • +14% Spell DMG',
    description: 'Holy Bolts, Sanctuary Nova, and Judgment Rain pierce 18% enemy resistance with +14% Holy power.',
    accentColor: '#fef08a',
    effects: { resistanceShred: 0.18, spellDamageMult: 0.14 },
  },
  {
    id: 'pal_16_warden',
    vocationId: 'paladin',
    tier: 16,
    name: 'Gilded Warden',
    tagline: '+100 HP • +6 Shield DEF • +22% Heal',
    description: 'Reinforces frontline kiting with +100 Max HP, +6 Shield Defense, and +22% Divine Mend power.',
    accentColor: '#4ade80',
    effects: { maxHpBonus: 100, shieldDefBonus: 6, healMult: 0.22 },
  },
  {
    id: 'pal_20_executioner',
    vocationId: 'paladin',
    tier: 20,
    name: 'Seraphic Executioner',
    tagline: '+26% Boss DMG • +14% Crit • +12% ATK',
    description: 'Turns Raid Bosses into pincushions: +26% Boss/Elite damage, +14% Crit, and +12% Ranged damage.',
    accentColor: '#fb923c',
    effects: { bossDamageMult: 0.26, critBonus: 0.14, attackDamageMult: 0.12 },
  },
  {
    id: 'pal_20_crusader',
    vocationId: 'paladin',
    tier: 20,
    name: 'Immortal Crusader',
    tagline: '+1 Shield Target • +90 HP • +90 MP',
    description: 'Defy body-blocking traps with +1 Shield Target capacity, +90 Max HP, and +90 Max MP.',
    accentColor: '#93c5fd',
    effects: { maxShieldTargetsBonus: 1, maxHpBonus: 90, maxManaBonus: 90 },
  },

  // ================= DRUID =================
  {
    id: 'dru_12_permafrost',
    vocationId: 'druid',
    tier: 12,
    name: 'Permafrost Fracture',
    tagline: '+16% Resist Shred • +12% Spell DMG',
    description: 'Ice & Earth spells shatter 16% of enemy resistances and hit 12% harder across all biomes.',
    accentColor: '#38bdf8',
    effects: { resistanceShred: 0.16, spellDamageMult: 0.12 },
  },
  {
    id: 'dru_12_wildbloom',
    vocationId: 'druid',
    tier: 12,
    name: 'Wildbloom Vitality',
    tagline: '+30% Healing • +90 Max HP',
    description: "Nature's Mend and Vitality Runes restore 30% more HP while fortifying you with +90 Max HP.",
    accentColor: '#4ade80',
    effects: { healMult: 0.3, maxHpBonus: 90 },
  },
  {
    id: 'dru_16_thornweaver',
    vocationId: 'druid',
    tier: 16,
    name: 'Thornweaver Rhythm',
    tagline: '-18% Cooldowns • -12% Mana Costs',
    description: 'Cycle Briar Wall, Frost Wave, and Terra Wave 18% faster while reducing mana costs by 12%.',
    accentColor: '#86efac',
    effects: { cooldownReduction: 0.18, manaCostMult: -0.12 },
  },
  {
    id: 'dru_16_glacier',
    vocationId: 'druid',
    tier: 16,
    name: 'Glacial Conduit',
    tagline: '+150 Max MP • +25% Rune Power',
    description: 'Expands Arcane Shield buffer by +150 Max MP and amplifies Frost Nova & Death Runes by +25%.',
    accentColor: '#93c5fd',
    effects: { maxManaBonus: 150, runePowerMult: 0.25 },
  },
  {
    id: 'dru_20_elder',
    vocationId: 'druid',
    tier: 20,
    name: 'Elder of Eternal Winter',
    tagline: '+24% Spell DMG • +24% Boss DMG',
    description: 'Apex elemental command: +24% Spell Power and +24% Boss/Elite damage on every cast.',
    accentColor: '#7dd3fc',
    effects: { spellDamageMult: 0.24, bossDamageMult: 0.24 },
  },
  {
    id: 'dru_20_warden',
    vocationId: 'druid',
    tier: 20,
    name: 'Ancient Grove Guardian',
    tagline: '+140 HP • +140 MP • +14 SPD',
    description: 'Unbreakable deep-floor survivability: +140 Max HP, +140 Max MP, and +14 Movement Speed.',
    accentColor: '#a3e635',
    effects: { maxHpBonus: 140, maxManaBonus: 140, speedBonus: 14 },
  },
] as const;

export const MASTERY_BY_ID: Record<string, VocationMasteryDef> = Object.fromEntries(
  VOCATION_MASTERIES.map((m) => [m.id, m]),
);

export function getMasteriesForVocation(vocationId: VocationId): VocationMasteryDef[] {
  if (vocationId === 'adventurer') return [];
  return VOCATION_MASTERIES.filter((m) => m.vocationId === vocationId);
}

export interface AggregatedMasteryBonuses {
  attackDamageMult: number;
  spellDamageMult: number;
  critBonus: number;
  maxHpBonus: number;
  maxManaBonus: number;
  armorBonus: number;
  shieldDefBonus: number;
  speedBonus: number;
  cooldownReduction: number;
  manaCostMult: number;
  lifestealBonus: number;
  healMult: number;
  maxShieldTargetsBonus: number;
  runePowerMult: number;
  resistanceShred: number;
  bossDamageMult: number;
}

export function computeMasteryBonuses(
  vocationId: VocationId,
  chosen?: Partial<Record<MasteryTierLevel, string>>,
): AggregatedMasteryBonuses {
  const out: AggregatedMasteryBonuses = {
    attackDamageMult: 0,
    spellDamageMult: 0,
    critBonus: 0,
    maxHpBonus: 0,
    maxManaBonus: 0,
    armorBonus: 0,
    shieldDefBonus: 0,
    speedBonus: 0,
    cooldownReduction: 0,
    manaCostMult: 0,
    lifestealBonus: 0,
    healMult: 0,
    maxShieldTargetsBonus: 0,
    runePowerMult: 0,
    resistanceShred: 0,
    bossDamageMult: 0,
  };
  if (!chosen || vocationId === 'adventurer') return out;
  for (const tier of [12, 16, 20] as const) {
    const id = chosen[tier];
    if (!id) continue;
    const def = MASTERY_BY_ID[id];
    if (!def || def.vocationId !== vocationId || def.tier !== tier) continue;
    const e = def.effects;
    if (e.attackDamageMult) out.attackDamageMult += e.attackDamageMult;
    if (e.spellDamageMult) out.spellDamageMult += e.spellDamageMult;
    if (e.critBonus) out.critBonus += e.critBonus;
    if (e.maxHpBonus) out.maxHpBonus += e.maxHpBonus;
    if (e.maxManaBonus) out.maxManaBonus += e.maxManaBonus;
    if (e.armorBonus) out.armorBonus += e.armorBonus;
    if (e.shieldDefBonus) out.shieldDefBonus += e.shieldDefBonus;
    if (e.speedBonus) out.speedBonus += e.speedBonus;
    if (e.cooldownReduction) out.cooldownReduction += e.cooldownReduction;
    if (e.manaCostMult) out.manaCostMult += e.manaCostMult;
    if (e.lifestealBonus) out.lifestealBonus += e.lifestealBonus;
    if (e.healMult) out.healMult += e.healMult;
    if (e.maxShieldTargetsBonus) out.maxShieldTargetsBonus += e.maxShieldTargetsBonus;
    if (e.runePowerMult) out.runePowerMult += e.runePowerMult;
    if (e.resistanceShred) out.resistanceShred += e.resistanceShred;
    if (e.bossDamageMult) out.bossDamageMult += e.bossDamageMult;
  }
  return out;
}

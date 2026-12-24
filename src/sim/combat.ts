import { computeGearInstanceBonuses } from '../data/affixes';
import { getBestiaryDamageMult } from '../data/bestiary';
import { computeImbuementModifiers } from '../data/forge';
import { getItemDef } from '../data/items';
import { computeMasteryBonuses } from '../data/masteries';
import { getMonsterDef } from '../data/monsters';
import { computeSealModifiers } from '../data/seals';
import { getActiveRelicSets } from '../data/sets';
import type { ElementType, RelicSetId, StatusEffectType, UniqueEffectId } from '../data/types';
import { getVocationDef } from '../data/vocations';
import type { GameSimulation } from './engine';
import type { EliteAffix, MonsterEntity, PlayerState } from './types';

export function hasEliteAffix(monster: MonsterEntity, affix: EliteAffix): boolean {
  return monster.eliteAffix === affix || Boolean(monster.eliteAffixes?.includes(affix));
}

export interface DerivedPlayerStats {
  maxHp: number;
  maxMana: number;
  armor: number;
  shieldDef: number;
  attackBonus: number;
  magicLevel: number;
  meleeSkill: number;
  distanceSkill: number;
  shieldingSkill: number;
  speed: number;
  fireResist: number;
  earthResist: number;
  deathResist: number;
  energyResist: number;
  physicalResist: number;
  manaRegenBonus: number;
  hpRegenBonus: number;
  attackSpeedMult: number;
  cooldownMult: number;
  manaCostMult: number;
  potionMult: number;
  maxShieldTargets: number;
  critChance: number;
  critDamageBonus: number;
  manaOnKill: number;
  weaponRangeMult: number;
  energyIceDamageMult: number;
  meleeDamageMult: number;
  spellDamageMult: number;
  healMult: number;
  runePowerMult: number;
  resistanceShred: number;
  bossDamageMult: number;
  critLifeLeechPct: number;
  hitLifeLeechPct: number;
  meleeIgniteBurn: boolean;
  activeSets: RelicSetId[];
  elementalOverride?: ElementType;
  hybridElement?: ElementType;
  wandManaCost: number;
  preventsDrunk: boolean;
  grantsStealth: boolean;
  protectsLootOnDeath: boolean;
  hasEquipmentMagicShield: boolean;
  /** Finite HP cap for Arcane Shield barrier (Milestone 6.0A) */
  arcaneBarrierCap: number;
  /** Spell range multiplier (e.g., 0.45 for Inferno Spellblade melee battle-mage) */
  spellRangeMult: number;
  /** Energy-specific resistance shred (e.g., Mantle of Chain Conduit) */
  energyResistShred: number;
  /** Active build-defining class uniques currently equipped */
  activeUniques: UniqueEffectId[];
  /** Rolled affix Gold Find multiplier (Milestone 7.0A) */
  goldFindMult: number;
  /** Rolled affix Rare & Unique Loot Luck multiplier (Milestone 7.0A) */
  lootLuckMult: number;
}

export function hasUnique(player: PlayerState, effectId: UniqueEffectId): boolean {
  for (const itemId of Object.values(player.equipment)) {
    if (!itemId) continue;
    const def = getItemDef(itemId);
    if (def?.uniqueEffectId === effectId) return true;
  }
  return false;
}

export function computePlayerStats(player: PlayerState): DerivedPlayerStats {
  const voc = getVocationDef(player.vocationId);
  const lvlBonus = player.level - 1;

  let armor = voc.baseArmor;
  let shieldDef = voc.baseShieldDef;
  let attackBonus = 0;
  let magicLevelBonus = 0;
  let maxHpBonus = 0;
  let maxManaBonus = 0;
  let speedBonus = lvlBonus * 2.2;
  let fireResist = 0;
  let earthResist = 0;
  let deathResist = 0;
  let energyResist = 0;
  let physicalResist = 0;
  let heavyArmorCount = 0;
  let manaRegenBonus = 0;
  let hpRegenBonus = 0;
  let elementalOverride: ElementType | undefined;
  let hybridElement: ElementType | undefined;
  let wandManaCost = voc.autoAttack.manaCost ?? 0;
  let preventsDrunk = false;
  let grantsStealth = false;
  let protectsLootOnDeath = false;
  let hasEquipmentMagicShield = false;

  const activeUniques: UniqueEffectId[] = [];
  for (const itemId of Object.values(player.equipment)) {
    if (!itemId) continue;
    const def = getItemDef(itemId);
    if (def?.uniqueEffectId) activeUniques.push(def.uniqueEffectId);
    if (!def?.stats) continue;
    const s = def.stats;
    if (s.armor) armor += s.armor;
    if (s.shieldDef) shieldDef += s.shieldDef;
    if (s.attackBonus) attackBonus += s.attackBonus;
    if (s.magicLevelBonus) magicLevelBonus += s.magicLevelBonus;
    if (s.maxHpBonus) maxHpBonus += s.maxHpBonus;
    if (s.maxManaBonus) maxManaBonus += s.maxManaBonus;
    if (s.speedBonus) speedBonus += s.speedBonus;
    if (s.fireResist) fireResist += s.fireResist;
    if (s.earthResist) earthResist += s.earthResist;
    if (s.deathResist) deathResist += s.deathResist;
    if (s.energyResist) energyResist += s.energyResist;
    if (s.physicalResist) physicalResist += s.physicalResist;
    if (s.heavyArmor) heavyArmorCount += 1;
    if (s.manaRegenBonus) manaRegenBonus += s.manaRegenBonus;
    if (s.hpRegenBonus) hpRegenBonus += s.hpRegenBonus;
    if (s.elementalOverride) elementalOverride = s.elementalOverride;
    if (s.hybridElement) hybridElement = s.hybridElement;
    if (s.wandManaCost !== undefined) wandManaCost = s.wandManaCost;
    if (s.preventsDrunk) preventsDrunk = true;
    if (s.grantsStealth) grantsStealth = true;
    if (s.protectsLootOnDeath) protectsLootOnDeath = true;
    if (s.magicShieldOnEquip) hasEquipmentMagicShield = true;
  }

  // Upgrade stacks
  const u = player.upgradeStacks;
  const meleeUp = u['skill_melee'] ?? 0;
  const distUp = u['skill_distance'] ?? 0;
  const shieldUp = u['skill_shielding'] ?? 0;
  const mlUp = (u['magic_level_up'] ?? 0) + (u['druid_ml'] ?? 0);
  const vitUp = u['vitality_boost'] ?? 0;
  const strideUp = u['swift_stride'] ?? 0;
  const volleyUp = u['volley_mastery'] ?? 0;
  const discUp = u['exhaust_discipline'] ?? 0;
  const manaConsUp = u['mana_conservation'] ?? 0;
  const fireWardUp = u['fire_ward'] ?? 0;

  armor += shieldUp * 3;
  maxHpBonus += vitUp * 35;
  maxManaBonus += mlUp * 25;
  speedBonus += strideUp * 14 + volleyUp * 12;
  fireResist += fireWardUp * 0.15;
  earthResist += fireWardUp * 0.1;

  // Status speed modifiers
  let speedMult = 1;
  for (const st of player.statuses) {
    if (st.type === 'haste') speedMult += st.magnitude;
    if (st.type === 'shrine_fury') speedMult += 0.25;
    if (st.type === 'paralyze') speedMult -= st.magnitude;
    if (st.type === 'eagle_eye') speedMult -= 0.22;
  }
  speedMult = Math.max(0.32, speedMult);

  const phoenixMult = player.activeBlessings.includes('phoenix') ? 1.15 : 1.0;

  // Vocation Promotion signature passives!
  const isEliteKnight = player.isPromoted && player.vocationId === 'knight';
  const isMasterSorc = player.isPromoted && player.vocationId === 'sorcerer';
  const isRoyalPaladin = player.isPromoted && player.vocationId === 'paladin';

  const baseCdMult = Math.max(0.65, 1 - discUp * 0.1);
  const cooldownMult = isMasterSorc ? Math.max(0.55, baseCdMult * 0.85) : baseCdMult;

  const isMage = player.vocationId === 'sorcerer' || player.vocationId === 'druid';
  const heavyPenaltyMl = isMage ? heavyArmorCount * 3 : 0;
  const heavyPenaltyMana = isMage && heavyArmorCount > 0 ? 1 + heavyArmorCount * 0.15 : 1;

  const hasRadiantLantern = hasStatus(player.statuses, 'light');
  const hasShrineFury = hasStatus(player.statuses, 'shrine_fury');
  const hasShrineMana = hasStatus(player.statuses, 'shrine_mana');

  // 2-Piece Relic Set Bonuses
  const activeSets = getActiveRelicSets(player.equipment);
  const hasDragonscaleSet = activeSets.includes('dragonscale_vanguard');
  const hasSovereignSet = activeSets.includes('sovereign_of_night');
  const hasTempestSet = activeSets.includes('tempest_archmage');
  const hasWindwalkerSet = activeSets.includes('windwalker_ranger');

  if (hasDragonscaleSet) fireResist += 0.2;
  if (hasSovereignSet) speedBonus += 16;

  // Stackable Abyssal Seal Contracts
  const sealMods = computeSealModifiers(player.activeSeals ?? []);
  // Blacksmith Vorak's Runic Imbuements (normal runs only)
  const imb = computeImbuementModifiers(player.activeImbuements);
  armor += imb.armorBonus;
  shieldDef += imb.shieldDefBonus;
  maxHpBonus += imb.maxHpBonus;
  speedBonus += imb.speedBonus;
  fireResist += imb.elemResist;
  earthResist += imb.elemResist;
  deathResist += imb.elemResist;
  energyResist += imb.elemResist;
  physicalResist += imb.physicalResistBonus;
  manaRegenBonus += imb.manaRegenBonus;
  magicLevelBonus += imb.magicLevelBonus;

  // Permanent Lv.12 / Lv.16 / Lv.20 Vocation Masteries
  const mast = computeMasteryBonuses(player.vocationId, player.masteries);
  armor += mast.armorBonus;
  shieldDef += mast.shieldDefBonus;
  maxHpBonus += mast.maxHpBonus;
  maxManaBonus += mast.maxManaBonus;
  speedBonus += mast.speedBonus;

  // Milestone 7.0A: Rolled GearInstance Affixes & Corrupted Implicits!
  const aff = computeGearInstanceBonuses(Object.values(player.equippedInstances ?? {}));
  attackBonus += aff.attackBonus;
  armor += aff.armor;
  shieldDef += aff.shieldDef;
  magicLevelBonus += aff.magicLevelBonus;
  maxHpBonus += aff.maxHpBonus;
  maxManaBonus += aff.maxManaBonus;
  speedBonus += aff.speedBonus;
  fireResist += aff.fireResist;
  earthResist += aff.earthResist;
  energyResist += aff.energyResist;
  deathResist += aff.deathResist;
  physicalResist += aff.physicalResist;

  const baseMaxShield =
    (isEliteKnight ? 3 : 2) + imb.extraShieldTargets + mast.maxShieldTargetsBonus + aff.extraShieldTargets;
  const maxShieldTargets = Math.max(1, baseMaxShield + sealMods.maxShieldDelta);

  const baseManaCostMult =
    (1 - manaConsUp * 0.12) *
    heavyPenaltyMana *
    (hasTempestSet ? 0.85 : 1.0) *
    imb.manaCostMult *
    (1 + mast.manaCostMult);
  const baseCrit =
    (isRoyalPaladin ? 0.12 : 0) +
    (hasRadiantLantern ? 0.08 + sealMods.lanternCritBonus : 0) +
    (hasShrineFury ? 0.2 : 0) +
    (hasWindwalkerSet ? 0.15 : 0) +
    (hasSovereignSet ? 0.1 : 0) +
    imb.critChance +
    mast.critBonus;

  const hasBloodRage = hasStatus(player.statuses, 'blood_rage');
  const hasFireWeapon =
    player.equipment.weapon === 'fire_sword' ||
    player.equipment.weapon === 'abyssal_blade' ||
    hybridElement === 'fire';

  // Milestone 6.0A: 12 Build-Defining Class Unique stat modifiers & tradeoffs
  const uThornbound = activeUniques.includes('thornbound_demonplate');
  const uCleaver = activeUniques.includes('executioners_cleaver');
  const uMartyr = activeUniques.includes('bastion_of_the_martyr');
  const uSpellblade = activeUniques.includes('inferno_spellblade');
  const uBloodOaths = activeUniques.includes('grimoire_of_blood_oaths');
  const uChainConduit = activeUniques.includes('mantle_of_chain_conduit');
  const uDawnbreaker = activeUniques.includes('dawnbreaker_spear');
  const uInquisitor = activeUniques.includes('inquisitors_aegis_buckler');
  const uBlightedGrove = activeUniques.includes('rod_of_the_blighted_grove');
  const uPlaguewalker = activeUniques.includes('shroud_of_the_plaguewalker');

  const ironWrath = uMartyr ? Math.min(10, Math.max(0, player.ironWrathStacks ?? 0)) : 0;
  const computedMaxHp = Math.round((voc.baseHp + lvlBonus * voc.hpPerLevel + maxHpBonus) * phoenixMult);
  const rawMaxMana = voc.baseMana + lvlBonus * voc.manaPerLevel + maxManaBonus;
  const computedMaxMana = uMartyr ? Math.max(20, Math.round(rawMaxMana * 0.7)) : rawMaxMana;
  const isBloodOathLowLife = uBloodOaths && player.hp > 0 && player.hp < computedMaxHp * 0.5;
  const inquisitorCrit = uInquisitor ? Math.min(0.3, (armor * 0.5) / 100) : 0;

  if (uThornbound) speedMult *= 0.88;
  const finalSpeed = (voc.baseSpeed + speedBonus) * speedMult;
  const arcaneBarrierCap = Math.max(
    30,
    Math.round(computedMaxMana * 0.45 * (uBloodOaths ? 0.65 : 1.0) * sealMods.healAndBarrierMult),
  );

  return {
    maxHp: computedMaxHp,
    maxMana: computedMaxMana,
    armor,
    shieldDef,
    attackBonus,
    magicLevel: Math.max(1, Math.floor(player.magicLevel) + magicLevelBonus + mlUp * 3 - heavyPenaltyMl),
    meleeSkill: Math.floor(player.meleeSkill) + meleeUp * 3,
    distanceSkill: Math.floor(player.distanceSkill) + distUp * 4,
    shieldingSkill: Math.floor(player.shieldingSkill) + shieldUp * 4,
    speed: finalSpeed,
    fireResist: Math.min(0.85, fireResist),
    earthResist: Math.min(0.85, earthResist),
    deathResist: Math.min(0.85, deathResist),
    energyResist: Math.min(0.85, energyResist),
    physicalResist: Math.min(0.75, physicalResist),
    manaRegenBonus: manaRegenBonus + (hasShrineMana ? 18 : 0),
    hpRegenBonus,
    attackSpeedMult:
      (1 + meleeUp * 0.08 + distUp * 0.09 + (player.bloodPactActive ? 0.35 : 0) + imb.attackSpeedBonus + aff.attackSpeedPct) *
      (uCleaver ? 0.8 : 1.0),
    cooldownMult: Math.max(
      0.45,
      cooldownMult * imb.cooldownMult * (1 - mast.cooldownReduction) * Math.max(0.6, 1 - aff.cooldownReduction),
    ),
    manaCostMult: Math.max(0.45, baseManaCostMult * (uChainConduit ? 1.2 : 1.0)),
    potionMult: (1 + discUp * 0.15 + mast.healMult * 0.5) * (uPlaguewalker ? 0.8 : 1.0) * sealMods.healAndBarrierMult,
    maxShieldTargets,
    critChance: Math.min(0.95, baseCrit + aff.critChance + inquisitorCrit + (isBloodOathLowLife ? 0.45 : 0)),
    critDamageBonus: imb.critDamageBonus + aff.critDamageBonus + (isBloodOathLowLife ? 0.35 : 0),
    manaOnKill: imb.manaOnKill + aff.manaOnKill,
    weaponRangeMult:
      (isRoyalPaladin ? 1.2 : 1.0) * (hasWindwalkerSet ? 1.2 : 1.0) * (uDawnbreaker ? 0.75 : 1.0),
    energyIceDamageMult: hasTempestSet ? 1.14 : 1.0,
    meleeDamageMult:
      (hasDragonscaleSet ? 1.14 : 1.0) * (1 + mast.attackDamageMult + aff.meleeDamagePct) * (1 + ironWrath * 0.04),
    spellDamageMult: (1 + mast.spellDamageMult + aff.spellDamagePct) * (uBlightedGrove ? 0.7 : 1.0),
    healMult: (1 + mast.healMult) * (uPlaguewalker ? 0.8 : 1.0) * sealMods.healAndBarrierMult,
    runePowerMult: mast.runePowerMult,
    resistanceShred: mast.resistanceShred,
    bossDamageMult: 1 + mast.bossDamageMult,
    critLifeLeechPct: hasSovereignSet ? 0.1 : 0,
    hitLifeLeechPct:
      (player.bloodPactActive ? 0.2 : 0) +
      imb.hitLifeLeechPct +
      mast.lifestealBonus +
      aff.lifeLeechPct +
      (hasBloodRage ? 0.08 : 0),
    meleeIgniteBurn: hasFireWeapon,
    activeSets,
    elementalOverride,
    hybridElement,
    wandManaCost,
    preventsDrunk,
    grantsStealth,
    protectsLootOnDeath,
    hasEquipmentMagicShield,
    arcaneBarrierCap,
    spellRangeMult: uSpellblade ? 0.45 : 1.0,
    energyResistShred: uChainConduit ? 0.15 : 0,
    activeUniques,
    goldFindMult: 1 + aff.goldFindPct,
    lootLuckMult: 1 + aff.lootLuckPct,
  };
}

/**
 * Returns true when the player is positioned diagonally relative to a monster's facing
 * (rewarding classic Tibia diagonal Dragon-kiting for the Diagonal Duelist Keystone).
 */
export function isPlayerDiagonalToMonster(player: PlayerState, m: MonsterEntity): boolean {
  const dx = Math.abs(player.x - m.x);
  const dy = Math.abs(player.y - m.y);
  if (dx < 10 || dy < 10) return false;
  const ratio = Math.min(dx, dy) / Math.max(dx, dy);
  return ratio >= 0.42;
}

/**
 * Evaluates the Diagonal Duelist Keystone when targeting an Elite Champion or Raid Boss.
 * Returns extra crit chance (+0.40) and trims 1.5s off Haste cooldown on proc!
 */
export function evaluateDiagonalDuelist(sim: GameSimulation, target: MonsterEntity): number {
  const p = sim.player;
  if ((p.upgradeStacks['keystone_diagonal_duelist'] ?? 0) <= 0) return 0;
  if (!target.isBoss && !target.eliteAffix) return 0;
  if (!isPlayerDiagonalToMonster(p, target)) return 0;

  if (sim.diagonalDuelistCooldown <= 0) {
    sim.diagonalDuelistCooldown = 2.0;
    if ((p.spellCooldowns['haste'] ?? 0) > 0) {
      p.spellCooldowns['haste'] = Math.max(0, p.spellCooldowns['haste']! - 1.5);
      if (p.spellCooldowns['haste'] <= 0) delete p.spellCooldowns['haste'];
    }
    sim.emit({
      type: 'keystone_proc',
      keystoneId: 'keystone_diagonal_duelist',
      name: 'DIAGONAL DUELIST!',
      x: p.x,
      y: p.y,
      colorHex: '#facc15',
      range: 54,
    });
  }
  return 0.4;
}

export function hasStatus(
  statuses: Array<{ type: StatusEffectType }>,
  type: StatusEffectType,
): boolean {
  return statuses.some((s) => s.type === type);
}

export function applyStatus(
  statuses: Array<{ type: StatusEffectType; remaining: number; magnitude: number; tickTimer: number }>,
  type: StatusEffectType,
  duration: number,
  magnitude: number,
): void {
  // Purify's 2s ward blocks new Poison, Burn, Drunk, or Paralyze ailments!
  if (
    (type === 'poison' || type === 'burn' || type === 'drunk' || type === 'paralyze') &&
    hasStatus(statuses, 'purify_ward')
  ) {
    return;
  }
  const existing = statuses.find((s) => s.type === type);
  if (existing) {
    existing.remaining = Math.max(existing.remaining, duration);
    existing.magnitude = Math.max(existing.magnitude, magnitude);
  } else {
    statuses.push({ type, remaining: duration, magnitude, tickTimer: 1.0 });
  }
}

export function removeStatus(
  statuses: Array<{ type: StatusEffectType }>,
  type: StatusEffectType,
): void {
  for (let i = statuses.length - 1; i >= 0; i--) {
    if (statuses[i]!.type === type) statuses.splice(i, 1);
  }
}

/**
 * Resolves incoming damage against the player using classic Tibia defense rules:
 * 1) 2-target shielding cap (3rd+ attacker breaks shield!)
 * 2) Armor mitigation (yellow spark on full absorb)
 * 3) Elemental resistance
 * 4) utamo vita Magic Shield mana absorption + shatter overflow
 */
export function applyDamageToPlayer(
  sim: GameSimulation,
  rawDamage: number,
  element: ElementType,
  isMelee: boolean,
  killerName: string,
  attackerId?: number,
  isDoT = false,
): number {
  const player = sim.player;
  if (sim.phase !== 'playing' || rawDamage <= 0 || player.invulnTimer > 0) return 0;

  const stats = computePlayerStats(player);
  let remaining = rawDamage;

  // Bastion of the Martyr (Knight Shield Unique): gain Iron Wrath stack on any direct hit/block!
  if (!isDoT && stats.activeUniques.includes('bastion_of_the_martyr')) {
    player.ironWrathStacks = Math.min(10, (player.ironWrathStacks ?? 0) + 1);
    player.ironWrathTimer = 6.5;
  }

  // Thornbound Demonplate (Knight Armor Unique): reflect 220% ARM AoE Bleed pulse & shave 0.4s off Whirlwind Cleave CD!
  if (isMelee && !isDoT && stats.activeUniques.includes('thornbound_demonplate') && (player.thornsIcd ?? 0) <= 0) {
    player.thornsIcd = 0.75;
    const thornsDmg = Math.max(18, Math.round(stats.armor * 2.2));
    const nearby: MonsterEntity[] = [];
    sim.spatialHash.queryRadius(player.x, player.y, 110, nearby);
    for (const m of nearby) {
      if (m.hp <= 0) continue;
      const ang = Math.atan2(m.y - player.y, m.x - player.x);
      applyDamageToMonster(sim, m, thornsDmg, 'physical', ang, 55, false, true);
      applyStatus(m.statuses, 'burn', 3.0, Math.max(6, Math.round(thornsDmg * 0.25)));
    }
    if ((player.spellCooldowns['whirlwind_cleave'] ?? 0) > 0) {
      player.spellCooldowns['whirlwind_cleave'] = Math.max(0, player.spellCooldowns['whirlwind_cleave']! - 0.4);
    }
    sim.emit({
      type: 'keystone_proc',
      keystoneId: 'unique_thornbound',
      name: 'THORNBOUND PULSE!',
      x: player.x,
      y: player.y,
      colorHex: '#f43f5e',
      range: 110,
    });
  }

  // Inquisitor's Aegis-Buckler (Paladin Shield Unique): ranged hit fires homing Divine Retribution Bolt (+60% vs Bosses)!
  if (
    !isMelee &&
    !isDoT &&
    stats.activeUniques.includes('inquisitors_aegis_buckler') &&
    (player.retributionIcd ?? 0) <= 0
  ) {
    player.retributionIcd = 0.9;
    const target = sim.getLockedTarget() ?? sim.findNearestVisibleMonster(340);
    if (target) {
      const ang = Math.atan2(target.y - player.y, target.x - player.x);
      const boltDmg = Math.round(
        (55 + stats.distanceSkill * 1.4 + stats.armor * 1.6) * (target.isBoss ? 1.6 : 1.0),
      );
      sim.spawnProjectile({
        owner: 'player',
        x: player.x,
        y: player.y,
        vx: Math.cos(ang) * 460,
        vy: Math.sin(ang) * 460,
        radius: 9,
        damage: boltDmg,
        element: 'holy',
        remainingDist: 360,
        colorHex: '#fde047',
        glowHex: '#fef9c3',
        kind: 'bolt',
        crit: sim.rng.chance(stats.critChance),
      });
      sim.emit({
        type: 'keystone_proc',
        keystoneId: 'unique_inquisitor',
        name: 'DIVINE RETRIBUTION!',
        x: player.x,
        y: player.y,
        colorHex: '#fbbf24',
        range: 64,
      });
    }
  }

  // 1. Shielding check (tracks DISTINCT attackers per 1.0s cycle so 1v1 fast bosses never false-break shield!)
  if (isMelee) {
    // Reworked Blood Rage: halves shield defense (50%) instead of 100% lockout; Eagle Eye still drops shield while sniping
    const shieldDisabled = hasStatus(player.statuses, 'eagle_eye');
    const bloodRageShieldScale = hasStatus(player.statuses, 'blood_rage') ? 0.5 : 1.0;
    let justBroke = false;
    if (attackerId !== undefined) {
      if (!sim.shieldedAttackerIds.has(attackerId)) {
        sim.shieldedAttackerIds.add(attackerId);
        player.shieldedHitsThisCycle = sim.shieldedAttackerIds.size;
        justBroke = player.shieldedHitsThisCycle === stats.maxShieldTargets + 1;
      }
    } else {
      player.shieldedHitsThisCycle += 1;
      justBroke = player.shieldedHitsThisCycle === stats.maxShieldTargets + 1;
    }

    if (!shieldDisabled && player.shieldedHitsThisCycle <= stats.maxShieldTargets) {
      // Train shielding skill subtly when blocking (+25% with Blessing of Wisdom)
      const trainMult = player.activeBlessings.includes('wisdom') ? 1.25 : 1.0;
      player.shieldingSkill += 0.04 * trainMult;
      const elemFactor = element === 'physical' ? 1.0 : 0.5;
      const shieldPower =
        stats.shieldDef * (1 + stats.shieldingSkill * 0.032) * elemFactor * bloodRageShieldScale;
      const blockRoll = sim.rng.range(0.35, 1.0) * shieldPower;

      // Bastion Riposte Keystone: triggers on any shielded hit (full OR partial block) with 1.0s ICD!
      if (
        (player.upgradeStacks['keystone_bastion_riposte'] ?? 0) > 0 &&
        sim.bastionRiposteCooldown <= 0
      ) {
        sim.bastionRiposteCooldown = 1.0;
        const riposteDmg = Math.max(20, Math.round(stats.shieldDef * 1.6 + stats.meleeSkill * 1.4));
        const nearby: MonsterEntity[] = [];
        sim.spatialHash.queryRadius(player.x, player.y, 90, nearby);
        for (const m of nearby) {
          if (m.hp <= 0) continue;
          const ang = Math.atan2(m.y - player.y, m.x - player.x);
          applyDamageToMonster(sim, m, riposteDmg, 'physical', ang, 115, false, true);
        }
        sim.emit({
          type: 'keystone_proc',
          keystoneId: 'keystone_bastion_riposte',
          name: 'BASTION RIPOSTE!',
          x: player.x,
          y: player.y,
          colorHex: '#93c5fd',
          range: 90,
        });
      }

      if (blockRoll >= remaining) {
        sim.emit({ type: 'shield_blocked', x: player.x, y: player.y });
        return 0;
      }
      remaining = Math.max(0, remaining - blockRoll * 0.65);
    } else if (!shieldDisabled && justBroke) {
      // Iconic Shield Break!
      sim.emit({ type: 'shield_broken', x: player.x, y: player.y });
      sim.emit({
        type: 'server_log',
        tone: 'danger',
        text: 'Your shield breaks under the swarm! Reposition immediately!',
      });
    }
  }

  // 2. Armor check (applies mainly to physical hits, lightly to elemental)
  const armorFactor = element === 'physical' ? 1.0 : 0.2;
  const armorRoll = sim.rng.range(0.45, 0.95) * stats.armor * armorFactor;
  if (armorRoll >= remaining && remaining > 0) {
    sim.emit({ type: 'armor_spark', x: player.x, y: player.y });
    return 0;
  }
  remaining = Math.max(1, remaining - armorRoll);

  // 3. Elemental resistance + Iron Guard 60% damage reduction
  let resist = 0;
  if (element === 'fire') resist = stats.fireResist;
  else if (element === 'earth') resist = stats.earthResist;
  else if (element === 'death') resist = stats.deathResist;
  else if (element === 'energy') resist = stats.energyResist;
  else if (element === 'physical') resist = stats.physicalResist;

  let reduced = remaining * (1 - resist);
  // Floor -4 Abyssal Power Sigil risk-reward trade (+30% damage dealt, +15% damage taken while standing inside)
  if (hasStatus(player.statuses, 'abyssal_surge')) {
    reduced *= 1.15;
  }
  if (hasStatus(player.statuses, 'iron_guard')) {
    reduced *= 0.4;
  } else if (hasStatus(player.statuses, 'radiant_ward')) {
    reduced *= 0.65;
  }
  if (stats.activeUniques.includes('bastion_of_the_martyr') && (player.ironWrathStacks ?? 0) > 0) {
    reduced *= Math.max(0.7, 1 - Math.min(10, player.ironWrathStacks!) * 0.03);
  }

  const finalDamage = Math.max(1, Math.round(reduced));

  // 4. Finite Capped Arcane Shield Barrier (Milestone 6.0A — 45% Max MP cap, no permanent invulnerability!)
  const hasShieldStatus = hasStatus(player.statuses, 'magic_shield');
  const magicShieldActive = hasShieldStatus || stats.hasEquipmentMagicShield;
  if (hasShieldStatus && player.arcaneBarrier <= 0 && !player.arcaneBarrierDepleted) {
    player.arcaneBarrierMax = stats.arcaneBarrierCap;
    player.arcaneBarrier = stats.arcaneBarrierCap;
  }

  if (magicShieldActive && player.mana > 0 && player.arcaneBarrier > 0) {
    const maxAbsorbByBarrier = Math.min(finalDamage, Math.ceil(player.arcaneBarrier));
    const manaNeeded = Math.ceil(maxAbsorbByBarrier * 1.15);
    const manaDrained = Math.min(player.mana, manaNeeded);
    const damageBlocked = Math.min(maxAbsorbByBarrier, Math.floor(manaDrained / 1.15));
    player.mana -= manaDrained;
    player.arcaneBarrier = Math.max(0, player.arcaneBarrier - damageBlocked);
    player.hitFlashTimer = 0.14;
    player.hitFlashMana = true;
    sim.emit({
      type: 'damage_dealt',
      target: 'player',
      targetId: 0,
      x: player.x,
      y: player.y,
      amount: manaDrained,
      element,
      manaAbsorbed: true,
    });

    // Storm Conduit Keystone: discharges Chain Lightning on direct hits (1.1s ICD, ignores DoT burn/poison!)
    if (
      !isDoT &&
      manaDrained > 0 &&
      (player.upgradeStacks['keystone_storm_conduit'] ?? 0) > 0 &&
      sim.stormConduitCooldown <= 0
    ) {
      sim.stormConduitCooldown = 1.1;
      const nearby: MonsterEntity[] = [];
      sim.spatialHash.queryRadius(player.x, player.y, 185, nearby);
      const targets = nearby
        .filter((m) => m.hp > 0 && !hasStatus(m.statuses, 'invisible'))
        .sort(
          (a, b) =>
            Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y),
        )
        .slice(0, 3);
      if (targets.length > 0) {
        const arcDmg = Math.max(20, Math.round(manaDrained * 0.6 + stats.magicLevel * 1.5));
        for (const t of targets) {
          const ang = Math.atan2(t.y - player.y, t.x - player.x);
          applyDamageToMonster(sim, t, arcDmg, 'energy', ang, 60, false, true);
        }
        sim.emit({
          type: 'keystone_proc',
          keystoneId: 'keystone_storm_conduit',
          name: 'STORM CONDUIT!',
          x: player.x,
          y: player.y,
          colorHex: '#38bdf8',
          range: 155,
        });
      }
    }

    const overflow = Math.max(0, finalDamage - damageBlocked);
    if (player.mana <= 0 || player.arcaneBarrier <= 0) {
      if (player.mana <= 0) player.mana = 0;
      player.arcaneBarrier = 0;
      player.arcaneBarrierDepleted = true;
      removeStatus(player.statuses, 'magic_shield');
      sim.emit({ type: 'magic_shield_shattered', x: player.x, y: player.y });
      sim.emit({
        type: 'server_log',
        tone: 'danger',
        text:
          player.mana <= 0
            ? 'Your Arcane Shield shattered! Mana depleted!'
            : 'Your Arcane Barrier shattered under the assault!',
      });
    }

    if (overflow > 0) {
      player.hp = Math.max(0, player.hp - overflow);
      player.hitFlashTimer = 0.14;
      player.hitFlashMana = false;
      sim.emit({
        type: 'damage_dealt',
        target: 'player',
        targetId: 0,
        x: player.x,
        y: player.y,
        amount: overflow,
        element,
      });
    }
  } else {
    player.hp = Math.max(0, player.hp - finalDamage);
    player.hitFlashTimer = 0.14;
    player.hitFlashMana = false;
    sim.emit({
      type: 'damage_dealt',
      target: 'player',
      targetId: 0,
      x: player.x,
      y: player.y,
      amount: finalDamage,
      element,
    });
  }

  if (player.hp <= 0) {
    if (player.phoenixSparkAvailable) {
      player.phoenixSparkAvailable = false;
      const reviveHp = Math.max(1, Math.round(stats.maxHp * 0.25));
      const goldLost = Math.floor(player.gold * 0.5);
      player.gold = Math.max(0, player.gold - goldLost);
      player.hp = reviveHp;
      player.invulnTimer = 1.0;
      sim.emit({ type: 'heal', target: 'player', x: player.x, y: player.y, amount: reviveHp });
      sim.emit({
        type: 'server_log',
        tone: 'loot',
        text:
          goldLost > 0
            ? `BLESSING OF THE PHOENIX ignited! Revived at 25% HP (-${goldLost} unbanked gp lost)!`
            : 'BLESSING OF THE PHOENIX ignited! You cheat death with 25% HP!',
      });
      return finalDamage;
    }
    sim.handlePlayerDeath(killerName, stats.protectsLootOnDeath);
  }

  return finalDamage;
}

export function applyManaDrainToPlayer(
  sim: GameSimulation,
  rawDrain: number,
  sourceName: string,
): number {
  const player = sim.player;
  if (sim.phase !== 'playing' || rawDrain <= 0) return 0;
  const drained = Math.min(Math.floor(player.mana), rawDrain);
  player.mana = Math.max(0, player.mana - drained);
  if (drained > 0) {
    sim.emit({
      type: 'mana_drained',
      x: player.x,
      y: player.y,
      amount: drained,
      sourceName,
    });
  }
  if (player.mana <= 0 && hasStatus(player.statuses, 'magic_shield')) {
    removeStatus(player.statuses, 'magic_shield');
    sim.emit({ type: 'magic_shield_shattered', x: player.x, y: player.y });
    sim.emit({
      type: 'server_log',
      tone: 'danger',
      text: `${sourceName} drained your Mana — Arcane Shield shattered!`,
    });
  }
  return drained;
}

/**
 * Resolves player damage dealt to a monster, respecting strict Tibia
 * elemental resistances/immunities, knockback, and kill rewards.
 */
export function applyDamageToMonster(
  sim: GameSimulation,
  monster: MonsterEntity,
  rawDamage: number,
  element: ElementType,
  knockbackAngle: number,
  knockbackForce: number,
  isCrit = false,
  isAoE = false,
): number {
  if (monster.hp <= 0) return 0;

  // Taking damage immediately spooks a Covetous Treasure Goblin into full sprint!
  if (monster.isTreasureGoblin) {
    monster.goblinAlerted = true;
  }

  // Brief invulnerable roar window during Boss Phase II transition (distinct INVULNERABLE tag!)
  if ((monster.phaseInvulnTimer ?? 0) > 0) {
    sim.emit({
      type: 'damage_dealt',
      target: 'monster',
      targetId: monster.id,
      x: monster.x,
      y: monster.y,
      amount: 0,
      element,
      immune: true,
      invulnerable: true,
    });
    return 0;
  }

  const def = getMonsterDef(monster.defId);
  const pStatsForDmg = computePlayerStats(sim.player);
  const baseResist = def.resistances[element] ?? 0;
  // Crackable resistances: Druid Earth resist_shred (-20%), Mastery penetration, & Floor -2 Sanctified Crypt Brazier aura!
  const shredStatus = monster.statuses.find((s) => s.type === 'resist_shred');
  const brazierStrip = sim.isMonsterNearLitBrazier(monster.x, monster.y) ? 0.2 : 0;
  const elemShred = element === 'energy' ? pStatsForDmg.energyResistShred : 0;
  const totalShred = (shredStatus?.magnitude ?? 0) + pStatsForDmg.resistanceShred + elemShred + brazierStrip;
  const resist = baseResist >= 1.0 ? 1.0 : Math.max(-0.5, baseResist - (baseResist > 0 ? totalShred : 0));

  if (resist >= 1.0) {
    sim.emit({
      type: 'damage_dealt',
      target: 'monster',
      targetId: monster.id,
      x: monster.x,
      y: monster.y,
      amount: 0,
      element,
      immune: true,
    });
    return 0;
  }

  const charmMult = getBestiaryDamageMult(monster.defId, sim.getSpeciesKills(monster.defId));
  const bossMult = monster.isBoss || monster.eliteAffix ? pStatsForDmg.bossDamageMult : 1.0;
  const sigilMult = hasStatus(sim.player.statuses, 'abyssal_surge') ? 1.3 : 1.0;
  // Additive Critical Precision bonus on top of base 1.6x crit multiplier (1.6 -> 1.75/1.85/1.98x, not multiplicative 2.21x!)
  const critBonusMult = isCrit && pStatsForDmg.critDamageBonus > 0 ? (1.6 + pStatsForDmg.critDamageBonus) / 1.6 : 1;
  // Shielding Elite dome reduces incoming damage by 85% while active!
  const shieldingMult = (monster.shieldingActiveTimer ?? 0) > 0 ? 0.15 : 1.0;
  const finalDamage = Math.max(
    1,
    Math.round(rawDamage * (1 - resist) * charmMult * bossMult * sigilMult * critBonusMult * shieldingMult),
  );

  // Arcane-Warded Elite barrier absorbs incoming damage before HP!
  let hpDamage = finalDamage;
  if (hasEliteAffix(monster, 'arcane_ward') && (monster.eliteShield ?? 0) > 0) {
    monster.eliteShieldDelay = 3.5;
    const absorbed = Math.min(monster.eliteShield!, hpDamage);
    monster.eliteShield = Math.max(0, monster.eliteShield! - absorbed);
    hpDamage -= absorbed;
    if (absorbed > 0) {
      sim.emit({
        type: 'damage_dealt',
        target: 'monster',
        targetId: monster.id,
        x: monster.x,
        y: monster.y,
        amount: absorbed,
        element,
        manaAbsorbed: true,
      });
    }
  } else if (hasEliteAffix(monster, 'arcane_ward')) {
    monster.eliteShieldDelay = 3.5;
  }

  if (hpDamage > 0) {
    monster.hp -= hpDamage;
  }
  monster.hitFlashTimer = 0.09;

  // AoE / direct spell hits reveal invisible Shadow Warlocks cleanly!
  if (hasStatus(monster.statuses, 'invisible')) {
    removeStatus(monster.statuses, 'invisible');
  }

  // Apply crisp knockback (bosses & elites resist knockback)
  const kbMult = monster.isBoss ? 0.18 : monster.eliteAffix ? 0.45 : 1.0;
  if (knockbackForce > 0) {
    monster.vx += Math.cos(knockbackAngle) * knockbackForce * kbMult;
    monster.vy += Math.sin(knockbackAngle) * knockbackForce * kbMult;
  }

  if (hpDamage > 0) {
    sim.emit({
      type: 'damage_dealt',
      target: 'monster',
      targetId: monster.id,
      x: monster.x,
      y: monster.y,
      amount: hpDamage,
      element,
      crit: isCrit,
    });

    // Blood Pact Frenzy, Vampiric Leech & Sovereign of Night (0.35x AoE leech dampening prevents 800 HP multi-mob bursts!)
    const pStats = computePlayerStats(sim.player);
    const aoeLeechScale = isAoE ? 0.35 : 1.0;
    let leechTotal = 0;
    if (pStats.hitLifeLeechPct > 0) {
      leechTotal += Math.round(hpDamage * pStats.hitLifeLeechPct * aoeLeechScale);
    }
    if (isCrit && pStats.critLifeLeechPct > 0) {
      leechTotal += Math.round(hpDamage * pStats.critLifeLeechPct * aoeLeechScale);
    }
    if (leechTotal > 0 && sim.player.hp > 0 && sim.player.hp < sim.player.maxHp) {
      sim.player.hp = Math.min(sim.player.maxHp, sim.player.hp + leechTotal);
      sim.emit({ type: 'heal', target: 'player', x: sim.player.x, y: sim.player.y, amount: leechTotal });
    }
  }

  // Chalice of Eternal Winter (Druid Offhand Unique): Chilled foes below 25% HP (12% Boss) Shatter in an Ice AoE!
  if (
    monster.hp > 0 &&
    pStatsForDmg.activeUniques.includes('chalice_of_eternal_winter') &&
    hasStatus(monster.statuses, 'chill')
  ) {
    const shatterThreshold = monster.isBoss ? 0.12 : 0.25;
    if (monster.hp <= monster.maxHp * shatterThreshold) {
      const shatterAoEDmg = Math.max(25, Math.round(monster.maxHp * 0.18));
      const sx = monster.x;
      const sy = monster.y;
      monster.hp = 0;
      sim.emit({
        type: 'keystone_proc',
        keystoneId: 'unique_chalice_shatter',
        name: 'GLACIAL SHATTER!',
        x: sx,
        y: sy,
        colorHex: '#38bdf8',
        range: 125,
      });
      const nearby: MonsterEntity[] = [];
      sim.spatialHash.queryRadius(sx, sy, 125, nearby);
      for (const other of nearby) {
        if (other.id === monster.id || other.hp <= 0) continue;
        const ang = Math.atan2(other.y - sy, other.x - sx);
        applyDamageToMonster(sim, other, shatterAoEDmg, 'ice', ang, 75, false, true);
      }
    }
  }

  // Raid Boss Phase II Enrage transition (50% HP normal, 65% HP under Seal of the Enraged Sovereign or Cinder Labyrinth Uber!)
  const bossP2Pct = Math.max(
    computeSealModifiers(sim.activeSeals).bossPhase2Threshold,
    sim.pinnacleMode === 'cinder_labyrinth' ? 0.65 : 0.5,
  );
  if (
    monster.isBoss &&
    monster.hp > 0 &&
    (monster.bossPhase ?? 1) === 1 &&
    monster.hp <= monster.maxHp * bossP2Pct
  ) {
    sim.triggerBossPhase2(monster);
  }

  if (monster.hp <= 0) {
    sim.handleMonsterKilled(monster);
  }

  return finalDamage;
}

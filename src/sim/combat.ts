import { getBestiaryDamageMult } from '../data/bestiary';
import { getItemDef } from '../data/items';
import { getMonsterDef } from '../data/monsters';
import type { ElementType, StatusEffectType } from '../data/types';
import { getVocationDef } from '../data/vocations';
import type { GameSimulation } from './engine';
import type { MonsterEntity, PlayerState } from './types';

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
  attackSpeedMult: number;
  cooldownMult: number;
  manaCostMult: number;
  potionMult: number;
  maxShieldTargets: number;
  critChance: number;
  weaponRangeMult: number;
  elementalOverride?: ElementType;
  hybridElement?: ElementType;
  wandManaCost: number;
  preventsDrunk: boolean;
  grantsStealth: boolean;
  protectsLootOnDeath: boolean;
  hasEquipmentMagicShield: boolean;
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
  let elementalOverride: ElementType | undefined;
  let hybridElement: ElementType | undefined;
  let wandManaCost = voc.autoAttack.manaCost ?? 0;
  let preventsDrunk = false;
  let grantsStealth = false;
  let protectsLootOnDeath = false;
  let hasEquipmentMagicShield = false;

  for (const itemId of Object.values(player.equipment)) {
    if (!itemId) continue;
    const def = getItemDef(itemId);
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

  const baseMaxHp = voc.baseHp + lvlBonus * voc.hpPerLevel + maxHpBonus;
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
  return {
    maxHp: Math.round(baseMaxHp * phoenixMult),
    maxMana: voc.baseMana + lvlBonus * voc.manaPerLevel + maxManaBonus,
    armor,
    shieldDef,
    attackBonus,
    magicLevel: Math.max(1, Math.floor(player.magicLevel) + magicLevelBonus + mlUp * 3 - heavyPenaltyMl),
    meleeSkill: Math.floor(player.meleeSkill) + meleeUp * 3,
    distanceSkill: Math.floor(player.distanceSkill) + distUp * 4,
    shieldingSkill: Math.floor(player.shieldingSkill) + shieldUp * 4,
    speed: (voc.baseSpeed + speedBonus) * speedMult,
    fireResist: Math.min(0.85, fireResist),
    earthResist: Math.min(0.85, earthResist),
    deathResist: Math.min(0.85, deathResist),
    energyResist: Math.min(0.85, energyResist),
    physicalResist: Math.min(0.75, physicalResist),
    manaRegenBonus: manaRegenBonus + (hasShrineMana ? 18 : 0),
    attackSpeedMult: 1 + meleeUp * 0.08 + distUp * 0.09,
    cooldownMult,
    manaCostMult: Math.max(0.6, (1 - manaConsUp * 0.12) * heavyPenaltyMana),
    potionMult: 1 + discUp * 0.15,
    maxShieldTargets: isEliteKnight ? 3 : 2,
    critChance: (isRoyalPaladin ? 0.12 : 0) + (hasRadiantLantern ? 0.08 : 0) + (hasShrineFury ? 0.2 : 0),
    weaponRangeMult: isRoyalPaladin ? 1.2 : 1.0,
    elementalOverride,
    hybridElement,
    wandManaCost,
    preventsDrunk,
    grantsStealth,
    protectsLootOnDeath,
    hasEquipmentMagicShield,
  };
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
): number {
  const player = sim.player;
  if (sim.phase !== 'playing' || rawDamage <= 0 || player.invulnTimer > 0) return 0;

  const stats = computePlayerStats(player);
  let remaining = rawDamage;

  // 1. Shielding check (all melee attacks: 100% power vs Physical, 50% vs Elemental melee!)
  if (isMelee) {
    const shieldDisabled =
      hasStatus(player.statuses, 'blood_rage') || hasStatus(player.statuses, 'eagle_eye');
    player.shieldedHitsThisCycle += 1;

    if (!shieldDisabled && player.shieldedHitsThisCycle <= stats.maxShieldTargets) {
      // Train shielding skill subtly when blocking (+25% with Blessing of Wisdom)
      const trainMult = player.activeBlessings.includes('wisdom') ? 1.25 : 1.0;
      player.shieldingSkill += 0.04 * trainMult;
      const elemFactor = element === 'physical' ? 1.0 : 0.5;
      const shieldPower = stats.shieldDef * (1 + stats.shieldingSkill * 0.032) * elemFactor;
      const blockRoll = sim.rng.range(0.35, 1.0) * shieldPower;

      if (blockRoll >= remaining) {
        sim.emit({ type: 'shield_blocked', x: player.x, y: player.y });
        return 0;
      }
      remaining = Math.max(0, remaining - blockRoll * 0.65);
    } else if (!shieldDisabled && player.shieldedHitsThisCycle === stats.maxShieldTargets + 1) {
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
  if (hasStatus(player.statuses, 'iron_guard')) {
    reduced *= 0.4;
  } else if (hasStatus(player.statuses, 'radiant_ward')) {
    reduced *= 0.65;
  }

  const finalDamage = Math.max(1, Math.round(reduced));

  // 4. Magic Shield (utamo vita or Energy Ring)
  const magicShieldActive =
    hasStatus(player.statuses, 'magic_shield') || stats.hasEquipmentMagicShield;

  if (magicShieldActive && player.mana > 0) {
    // Hardcore Tibia utamo vita: 1.15x Mana burn rate prevents trivial facetanking
    const manaNeeded = Math.ceil(finalDamage * 1.15);
    const manaDrained = Math.min(player.mana, manaNeeded);
    const damageBlocked = Math.min(finalDamage, Math.floor(manaDrained / 1.15));
    player.mana -= manaDrained;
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

    const overflow = Math.max(0, finalDamage - damageBlocked);
    if (player.mana <= 0) {
      player.mana = 0;
      removeStatus(player.statuses, 'magic_shield');
      sim.emit({ type: 'magic_shield_shattered', x: player.x, y: player.y });
      sim.emit({
        type: 'server_log',
        tone: 'danger',
        text: 'Your Arcane Shield shattered! Mana depleted!',
      });
    }

    if (overflow > 0) {
      player.hp = Math.max(0, player.hp - overflow);
      player.hitFlashTimer = 0.14;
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
      const reviveHp = Math.max(1, Math.round(stats.maxHp * 0.15));
      player.hp = reviveHp;
      player.invulnTimer = 1.5;
      sim.emit({ type: 'heal', target: 'player', x: player.x, y: player.y, amount: reviveHp });
      sim.emit({
        type: 'server_log',
        tone: 'loot',
        text: 'BLESSING OF THE PHOENIX ignited! You cheat death with 15% HP!',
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
): number {
  if (monster.hp <= 0) return 0;

  const def = getMonsterDef(monster.defId);
  const resist = def.resistances[element] ?? 0;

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
  const finalDamage = Math.max(1, Math.round(rawDamage * (1 - resist) * charmMult));

  // Arcane-Warded Elite barrier absorbs incoming damage before HP!
  let hpDamage = finalDamage;
  if (monster.eliteAffix === 'arcane_ward' && (monster.eliteShield ?? 0) > 0) {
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
  } else if (monster.eliteAffix === 'arcane_ward') {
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
  }

  // Raid Boss 50% HP Phase II Enrage transition!
  if (
    monster.isBoss &&
    monster.hp > 0 &&
    (monster.bossPhase ?? 1) === 1 &&
    monster.hp <= monster.maxHp * 0.5
  ) {
    sim.triggerBossPhase2(monster);
  }

  if (monster.hp <= 0) {
    sim.handleMonsterKilled(monster);
  }

  return finalDamage;
}

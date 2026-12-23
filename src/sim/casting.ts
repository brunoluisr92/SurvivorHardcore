import { canVocationEquip, getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { SpellDef } from '../data/types';
import {
  applyDamageToMonster,
  applyStatus,
  computePlayerStats,
  evaluateDiagonalDuelist,
  hasStatus,
  removeStatus,
} from './combat';
import type { GameSimulation } from './engine';
import { tryBreakBarrelsInArea } from './props';
import type { MonsterEntity } from './types';

export type ActionResult = 'executed' | 'on_cooldown' | 'unavailable';

function normalizeAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

export function getBackpackCount(sim: GameSimulation, itemId: string): number {
  let total = 0;
  for (const stack of sim.player.backpack) {
    if (stack.itemId === itemId) total += stack.count;
  }
  return total;
}

export function consumeBackpackItem(sim: GameSimulation, itemId: string, amount = 1): boolean {
  for (let i = 0; i < sim.player.backpack.length; i++) {
    const stack = sim.player.backpack[i]!;
    if (stack.itemId === itemId && stack.count >= amount) {
      stack.count -= amount;
      if (stack.count <= 0) {
        sim.player.backpack.splice(i, 1);
      }
      return true;
    }
  }
  return false;
}

export function addBackpackItem(sim: GameSimulation, itemId: string, count = 1): void {
  const existing = sim.player.backpack.find((s) => s.itemId === itemId);
  if (existing) {
    existing.count += count;
  } else {
    sim.player.backpack.push({ itemId, count });
  }
}

export function tryUsePotion(sim: GameSimulation, kind: 'hp' | 'mp'): ActionResult {
  const player = sim.player;
  if (player.groupCooldowns.potion > 0) return 'on_cooldown';

  const stats = computePlayerStats(player);
  const candidates =
    kind === 'hp'
      ? ['strong_health_potion', 'health_potion']
      : ['strong_mana_potion', 'mana_potion'];

  for (const id of candidates) {
    if (getBackpackCount(sim, id) <= 0) continue;
    const def = getItemDef(id);
    if (!def?.consumable) continue;

    if (kind === 'hp' && player.hp >= stats.maxHp) return 'unavailable';
    if (kind === 'mp' && player.mana >= stats.maxMana) return 'unavailable';

    consumeBackpackItem(sim, id, 1);
    // Hardcore Sustain Economy (M6.0A): 2.2s potion cooldown so potions are tactical, not spam-infinite!
    const discUp = player.upgradeStacks['exhaust_discipline'] ?? 0;
    player.groupCooldowns.potion = 2.2 * Math.max(0.7, 1 - discUp * 0.1);

    if (kind === 'hp' && def.consumable.hpRestore) {
      const amount = Math.round(def.consumable.hpRestore * stats.potionMult);
      player.hp = Math.min(stats.maxHp, player.hp + amount);
      sim.emit({ type: 'potion_used', kind: 'hp', x: player.x, y: player.y, amount });
      sim.emit({ type: 'heal', target: 'player', x: player.x, y: player.y, amount });
    } else if (kind === 'mp' && def.consumable.manaRestore) {
      const amount = Math.round(def.consumable.manaRestore * stats.potionMult);
      player.mana = Math.min(stats.maxMana, player.mana + amount);
      sim.emit({ type: 'potion_used', kind: 'mp', x: player.x, y: player.y, amount });
    }
    return 'executed';
  }

  return 'unavailable';
}

export function tryQuickSwapRing(sim: GameSimulation): ActionResult {
  const player = sim.player;
  const ringInBagIdx = player.backpack.findIndex((stack) => {
    const def = getItemDef(stack.itemId);
    return (
      def?.category === 'equipment' &&
      def.slot === 'ring' &&
      canVocationEquip(player.vocationId, stack.itemId, player.equipment).ok
    );
  });

  if (ringInBagIdx === -1) return 'unavailable';

  const nextRingId = player.backpack[ringInBagIdx]!.itemId;
  consumeBackpackItem(sim, nextRingId, 1);

  const prevRingId = player.equipment.ring;
  if (prevRingId) {
    addBackpackItem(sim, prevRingId, 1);
  }
  player.equipment.ring = nextRingId;

  const ringDef = getItemDef(nextRingId);
  sim.emit({
    type: 'ring_swapped',
    itemId: nextRingId,
    label: ringDef?.name ?? nextRingId,
    x: player.x,
    y: player.y,
  });
  sim.emit({
    type: 'server_log',
    tone: 'system',
    text: `Equipped ${ringDef?.name ?? nextRingId}.`,
  });
  return 'executed';
}

function findMagneticMonster(
  sim: GameSimulation,
  rawAimX: number,
  rawAimY: number,
  maxRange: number,
  maxConeRad: number,
  cursorSnapRadius: number,
): MonsterEntity | null {
  const player = sim.player;
  const cursorDx = rawAimX - player.x;
  const cursorDy = rawAimY - player.y;
  const cursorDist = Math.hypot(cursorDx, cursorDy);
  const rawAngle = Math.atan2(cursorDy, cursorDx);

  let best: MonsterEntity | null = null;
  let bestScore = Infinity;

  for (const m of sim.monsters) {
    if (m.hp <= 0) continue;
    const distFromPlayer = Math.hypot(m.x - player.x, m.y - player.y);
    if (distFromPlayer > maxRange + m.radius + 32) continue;
    if (!sim.map.hasLineOfSight(player.x, player.y, m.x, m.y)) continue;

    // 1. Direct cursor proximity snap
    const distFromCursor = Math.hypot(m.x - rawAimX, m.y - rawAimY);
    if (cursorDist > 6 && distFromCursor <= cursorSnapRadius + m.radius) {
      const score = distFromCursor * 0.6;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
      continue;
    }

    // 2. Magnetic cone assist along aim ray
    if (cursorDist > 6 && maxConeRad > 0) {
      const mAngle = Math.atan2(m.y - player.y, m.x - player.x);
      const diff = Math.abs(normalizeAngle(mAngle - rawAngle));
      if (diff <= maxConeRad) {
        const score = diff * 180 + distFromPlayer * 0.25;
        if (score < bestScore) {
          bestScore = score;
          best = m;
        }
      }
    }
  }

  return best;
}

/**
 * Hybrid Tibia Target-Lock + Smart Aim Assist resolver:
 * - Locked target guides single-target projectiles, Death Rune, and nearby directional waves/beams.
 * - Unlocked casts use generous cursor proximity + magnetic cone assist so fast kiting feels crisp.
 * - Explicit mobile press-and-drag (`manualOverride = true`) strictly honors the dragged target/angle.
 */
function resolveSmartSpellAim(
  sim: GameSimulation,
  spell: SpellDef,
  rawAimX: number,
  rawAimY: number,
  manualOverride: boolean,
  mouseAimActive = false,
): { targetX: number; targetY: number; aimAngle: number } {
  const player = sim.player;
  const rawDx = rawAimX - player.x;
  const rawDy = rawAimY - player.y;
  const rawDist = Math.hypot(rawDx, rawDy);
  const isDefaultAim = rawDist < 4;
  const baseAngle = isDefaultAim ? player.aimAngle : Math.atan2(rawDy, rawDx);

  if (manualOverride) {
    return { targetX: rawAimX, targetY: rawAimY, aimAngle: baseAngle };
  }

  // Hybrid Smart Aim (M5.0B): On desktop with an actively moved mouse cursor,
  // directional waves (cone), corridor beams (beam), and cursor AoEs (aoe_cursor)
  // strictly obey the mouse pointer so players can lead moving packs & sweep corridors!
  // Auto-attacks, single-target bolts, and Death Runes still snap to the locked target,
  // while laptop keyboard-only & mobile quick-tap keep effortless Target-First.
  if (
    mouseAimActive &&
    !isDefaultAim &&
    (spell.shape === 'cone' || spell.shape === 'beam' || spell.shape === 'aoe_cursor')
  ) {
    return { targetX: rawAimX, targetY: rawAimY, aimAngle: baseAngle };
  }

  const locked = sim.getLockedTarget();
  const lockedDist = locked ? Math.hypot(locked.x - player.x, locked.y - player.y) : Infinity;
  const lockedVisible =
    locked !== null &&
    lockedDist <= spell.range + locked.radius + 44 &&
    sim.map.hasLineOfSight(player.x, player.y, locked.x, locked.y);

  // 1. Classic Tibia Target-First: Whenever an enemy is selected (red target square) and in range/LoS,
  // ALL combat skills (projectiles, beams, waves/cones, and AoE runes) fire straight at the selected enemy!
  // Only Arcane/Briar Walls and unlocked casts use the mouse pointer (plus explicit mobile press-and-drag).
  if (
    spell.shape === 'projectile' ||
    spell.id === 'rune_death' ||
    spell.shape === 'cone' ||
    spell.shape === 'beam' ||
    spell.shape === 'aoe_cursor'
  ) {
    if (locked && lockedVisible) {
      return {
        targetX: locked.x,
        targetY: locked.y,
        aimAngle: Math.atan2(locked.y - player.y, locked.x - player.x),
      };
    }

    if (spell.shape === 'aoe_cursor') {
      // Target-First & Laptop-Friendly: prefer locked target, then cursor-magnetic target,
      // then nearest visible monster in range before raw cursor coordinates!
      if (!isDefaultAim) {
        const mag = findMagneticMonster(sim, rawAimX, rawAimY, spell.range, 0, 56);
        if (mag) {
          return {
            targetX: mag.x,
            targetY: mag.y,
            aimAngle: Math.atan2(mag.y - player.y, mag.x - player.x),
          };
        }
      }
      const fallback = sim.findNearestVisibleMonster(spell.range);
      if (fallback) {
        return {
          targetX: fallback.x,
          targetY: fallback.y,
          aimAngle: Math.atan2(fallback.y - player.y, fallback.x - player.x),
        };
      }
      return {
        targetX: player.x + Math.cos(baseAngle) * Math.min(spell.range, 96),
        targetY: player.y + Math.sin(baseAngle) * Math.min(spell.range, 96),
        aimAngle: baseAngle,
      };
    }

    const mag = findMagneticMonster(sim, rawAimX, rawAimY, spell.range, isDefaultAim ? 0.36 : 0.22, 44);
    if (mag) {
      return {
        targetX: mag.x,
        targetY: mag.y,
        aimAngle: Math.atan2(mag.y - player.y, mag.x - player.x),
      };
    }
    if (isDefaultAim) {
      const fallback = sim.findNearestVisibleMonster(spell.range + 40);
      if (fallback) {
        return {
          targetX: fallback.x,
          targetY: fallback.y,
          aimAngle: Math.atan2(fallback.y - player.y, fallback.x - player.x),
        };
      }
    }
    return { targetX: rawAimX, targetY: rawAimY, aimAngle: baseAngle };
  }

  // 4. Temporary Walls (Arcane Wall / Briar Wall): manual cursor on desktop; smart defensive wall between player & threat on mobile quick-tap
  if (spell.shape === 'tile_wall' && isDefaultAim) {
    const threat = (locked && lockedVisible ? locked : null) ?? sim.findNearestVisibleMonster(spell.range);
    if (threat) {
      const angle = Math.atan2(threat.y - player.y, threat.x - player.x);
      const placeDist = Math.max(36, Math.min(spell.range, Math.hypot(threat.x - player.x, threat.y - player.y) * 0.55));
      return {
        targetX: player.x + Math.cos(angle) * placeDist,
        targetY: player.y + Math.sin(angle) * placeDist,
        aimAngle: angle,
      };
    }
    return {
      targetX: player.x + Math.cos(baseAngle) * 56,
      targetY: player.y + Math.sin(baseAngle) * 56,
      aimAngle: baseAngle,
    };
  }

  return { targetX: rawAimX, targetY: rawAimY, aimAngle: baseAngle };
}

export function tryCastSpell(
  sim: GameSimulation,
  spellId: string,
  aimWorldX: number,
  aimWorldY: number,
  manualAimOverride = false,
  mouseAimActive = false,
): ActionResult {
  const player = sim.player;
  const stats = computePlayerStats(player);

  // Sorcerer auto-heal fallback: if Full/Greater Heal exceeds current Mana, downgrade cleanly so SPACE/RMB never locks out!
  let effectiveSpellId = spellId;
  if (player.vocationId === 'sorcerer' && (spellId === 'heal_full' || spellId === 'heal_greater')) {
    const chain = spellId === 'heal_full' ? ['heal_full', 'heal_greater', 'heal_light'] : ['heal_greater', 'heal_light'];
    for (const candidateId of chain) {
      const cDef = getSpellDef(candidateId);
      if (!cDef) continue;
      if (!player.unlockedSpells.includes(candidateId)) continue;
      const cCost = Math.round(cDef.manaCost * stats.manaCostMult);
      if (player.mana >= cCost) {
        effectiveSpellId = candidateId;
        break;
      }
    }
  }

  const spell = getSpellDef(effectiveSpellId);
  if (!spell) return 'unavailable';

  // Must be unlocked unless it is a rune in backpack
  if (!spell.runeItemId && !player.unlockedSpells.includes(effectiveSpellId)) {
    return 'unavailable';
  }

  // Vitality Rune shares a brief 0.6s potion exhaustion to prevent instant 550+ HP double-heal cheese
  if (effectiveSpellId === 'rune_vitality' && player.groupCooldowns.potion > 0) {
    return 'on_cooldown';
  }

  // Check rune availability
  if (spell.runeItemId && getBackpackCount(sim, spell.runeItemId) <= 0) {
    sim.emitCastFailed('no_rune', 'NO RUNES!');
    return 'unavailable';
  }

  // Check exhaustion (group cooldown) and individual spell cooldown
  if (player.groupCooldowns[spell.group] > 0 || (player.spellCooldowns[effectiveSpellId] ?? 0) > 0) {
    return 'on_cooldown';
  }

  const manaCost = Math.round(spell.manaCost * stats.manaCostMult);
  // Grimoire of Blood Oaths (Sorcerer Unique): below 50% HP, spells can spend HP when Mana runs dry!
  const canBloodCast =
    stats.activeUniques.includes('grimoire_of_blood_oaths') &&
    player.hp < stats.maxHp * 0.5 &&
    player.mana < manaCost &&
    player.hp > manaCost - player.mana + 12;

  if (player.mana < manaCost && !canBloodCast) {
    sim.emitCastFailed('no_mana', 'NO MANA!');
    return 'unavailable';
  }

  // Resolve smart Hybrid Target-Lock + Active Mouse Cursor Aim coordinates
  const resolved = resolveSmartSpellAim(
    sim,
    spell,
    aimWorldX,
    aimWorldY,
    manualAimOverride,
    mouseAimActive,
  );
  let targetX = resolved.targetX;
  let targetY = resolved.targetY;
  const aimAngle = resolved.aimAngle;

  if (spell.shape === 'tile_wall') {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > spell.range) {
      targetX = player.x + (dx / dist) * spell.range;
      targetY = player.y + (dy / dist) * spell.range;
    }
    const wallKind = spell.wallKind ?? 'magic_wall';
    const wildUp = player.upgradeStacks['wild_sustain'] ?? 0;
    const duration = wallKind === 'wild_growth' ? 9.0 * (1 + wildUp * 0.25) : 8.0;
    let wall = sim.map.placeTempWall(targetX, targetY, duration, wallKind);
    let wallAngle = aimAngle;
    if (!wall) {
      // Laptop/trackpad fallback: if pointer sat on a wall or edge, place defensively between hero & nearest threat!
      const threat = sim.getLockedTarget() ?? sim.findNearestVisibleMonster(spell.range + 40);
      const fallbackAngle = threat
        ? Math.atan2(threat.y - player.y, threat.x - player.x)
        : player.aimAngle;
      wallAngle = fallbackAngle;
      const tryDists = threat
        ? [Math.max(40, Math.min(spell.range, Math.hypot(threat.x - player.x, threat.y - player.y) * 0.55)), 56, 84]
        : [52, 80];
      for (const d of tryDists) {
        wall = sim.map.placeTempWall(
          player.x + Math.cos(fallbackAngle) * d,
          player.y + Math.sin(fallbackAngle) * d,
          duration,
          wallKind,
        );
        if (wall) break;
      }
    }
    if (!wall) {
      sim.emitCastFailed('blocked', 'BLOCKED!');
      return 'unavailable';
    }
    // 3-Tile Perpendicular Barricade (M5.0B): flanks the center tile across the aim line to truly seal corridors!
    const perpX = Math.abs(Math.cos(wallAngle)) >= Math.abs(Math.sin(wallAngle)) ? 0 : sim.map.tileSize;
    const perpY = Math.abs(Math.cos(wallAngle)) >= Math.abs(Math.sin(wallAngle)) ? sim.map.tileSize : 0;
    for (const sign of [-1, 1] as const) {
      const fx = wall.x + perpX * sign;
      const fy = wall.y + perpY * sign;
      // Never trap the player inside their own flank tile!
      if (Math.hypot(fx - player.x, fy - player.y) > player.radius + sim.map.tileSize * 0.6) {
        sim.map.placeTempWall(fx, fy, duration, wallKind);
      }
    }
    targetX = wall.x;
    targetY = wall.y;
  }

  // Spend mana (or HP deficit via Grimoire of Blood Oaths) & rune charges, train Magic Level (+25% with Blessing of Wisdom)
  if (player.mana >= manaCost) {
    player.mana -= manaCost;
  } else {
    const hpDeficit = manaCost - Math.floor(player.mana);
    player.mana = 0;
    player.hp = Math.max(1, player.hp - hpDeficit);
  }
  if (manaCost > 0) {
    const trainMult = player.activeBlessings.includes('wisdom') ? 1.25 : 1.0;
    player.magicLevel += manaCost * 0.0045 * trainMult;
  }
  if (spell.runeItemId) {
    consumeBackpackItem(sim, spell.runeItemId, 1);
  }

  // Apply cooldown group + per-spell cooldown (Chalice of Eternal Winter: +25% Earth spell CD; Arcane Shield min 10s CD!)
  const earthCdPenalty =
    stats.activeUniques.includes('chalice_of_eternal_winter') && spell.element === 'earth' ? 1.25 : 1.0;
  player.groupCooldowns[spell.group] = spell.groupCooldown * stats.cooldownMult;
  const rawSpellCd = spell.cooldown * stats.cooldownMult * earthCdPenalty;
  player.spellCooldowns[effectiveSpellId] =
    effectiveSpellId === 'arcane_shield' ? Math.max(10.0, rawSpellCd) : rawSpellCd;
  if (effectiveSpellId === 'rune_vitality') {
    player.groupCooldowns.potion = Math.max(player.groupCooldowns.potion, 0.85);
  }

  executeSpellEffect(sim, spell, aimAngle, targetX, targetY);
  return 'executed';
}

function rollSpellPower(
  sim: GameSimulation,
  spell: SpellDef,
  bonusCritChance = 0,
): { amount: number; crit: boolean } {
  const player = sim.player;
  const stats = computePlayerStats(player);
  const base = sim.rng.range(spell.minPower, spell.maxPower);
  const weaponSkill = player.vocationId === 'paladin' ? stats.distanceSkill : stats.meleeSkill;
  // Hybrid offensive rune scaling (M5.0B): Knights & Paladins scale runes off max(ML, weaponSkill * 0.55)!
  const effectiveMl = spell.runeItemId
    ? Math.max(stats.magicLevel, weaponSkill * 0.55)
    : stats.magicLevel;
  let scaled = base + effectiveMl * spell.mlScaling + weaponSkill * spell.skillScaling;

  // Vocation Mastery multipliers (Spell Power, Healing Power, Rune Power)
  if (spell.group === 'attack' && spell.element !== 'physical') {
    scaled *= stats.spellDamageMult;
  } else if (spell.group === 'healing') {
    scaled *= stats.healMult;
  }
  if (spell.runeItemId && stats.runePowerMult > 0) {
    scaled *= 1 + stats.runePowerMult;
  }

  // Tempest Archmage 2pc Set Bonus (+25% Energy / Ice damage)
  if (
    spell.group === 'attack' &&
    (spell.element === 'energy' || spell.element === 'ice') &&
    stats.energyIceDamageMult > 1
  ) {
    scaled *= stats.energyIceDamageMult;
  }

  // Blood Rage bonus for physical melee spells; Iron Guard cuts attack spell power by 50% while tanking
  if (spell.element === 'physical' && hasStatus(player.statuses, 'blood_rage')) {
    scaled *= 1.38;
  }
  if (spell.group === 'attack' && hasStatus(player.statuses, 'iron_guard')) {
    scaled *= 0.5;
  }

  // Paladin Eagle Eye stance bonus (+42% Distance & Holy spell damage, minus heals)
  if (
    spell.group === 'attack' &&
    player.vocationId === 'paladin' &&
    (spell.element === 'physical' || spell.element === 'holy') &&
    hasStatus(player.statuses, 'eagle_eye')
  ) {
    scaled *= 1.42;
  }

  // Upgrade bonuses
  const cleaveUp = player.upgradeStacks['cleave_reach'] ?? 0;
  if (
    (spell.id === 'whirlwind_cleave' ||
      spell.id === 'front_sweep' ||
      spell.id === 'fierce_cleave' ||
      spell.id === 'axe_throw') &&
    cleaveUp > 0
  ) {
    scaled *= 1 + cleaveUp * 0.15;
  } else if (spell.id === 'execution_strike' && cleaveUp > 0) {
    scaled *= 1 + cleaveUp * 0.12;
  }
  if (
    (spell.id === 'whirlwind_cleave' ||
      spell.id === 'front_sweep' ||
      spell.id === 'fierce_cleave' ||
      spell.id === 'axe_throw' ||
      spell.id === 'execution_strike') &&
    stats.meleeDamageMult > 1
  ) {
    scaled *= stats.meleeDamageMult;
  }

  const waveUp = player.upgradeStacks['wave_mastery'] ?? 0;
  if (
    (spell.id === 'fire_wave' ||
      spell.id === 'lightning_beam' ||
      spell.id === 'storm_wave') &&
    waveUp > 0
  ) {
    scaled *= 1 + waveUp * 0.18;
  }

  const holyUp = player.upgradeStacks['holy_fervor'] ?? 0;
  if (
    (spell.id === 'holy_bolt' ||
      spell.id === 'sanctuary_nova' ||
      spell.id === 'judgment_rain') &&
    holyUp > 0
  ) {
    scaled *= 1 + holyUp * 0.18;
  }

  const volleyUp = player.upgradeStacks['volley_mastery'] ?? 0;
  if (
    (spell.id === 'spirit_lance' || spell.id === 'piercing_volley') &&
    volleyUp > 0
  ) {
    scaled *= 1 + volleyUp * 0.18;
  }

  const frostUp = player.upgradeStacks['frost_mastery'] ?? 0;
  if (
    (spell.id === 'frost_shard' ||
      spell.id === 'frost_wave' ||
      spell.id === 'eternal_winter') &&
    frostUp > 0
  ) {
    scaled *= 1 + frostUp * 0.14;
  }

  const earthUp = player.upgradeStacks['earthen_wrath'] ?? 0;
  if (
    (spell.id === 'briar_spike' ||
      spell.id === 'terra_wave' ||
      spell.id === 'wrath_of_roots') &&
    earthUp > 0
  ) {
    scaled *= 1 + earthUp * 0.24;
  }

  const wildUp = player.upgradeStacks['wild_sustain'] ?? 0;
  if (spell.id === 'natures_mend' && wildUp > 0) {
    scaled *= 1 + wildUp * 0.25;
  }

  // Elder Druid Promotion passive: +12% Frost & Nature spell power!
  if (
    player.isPromoted &&
    player.vocationId === 'druid' &&
    (spell.element === 'ice' || spell.element === 'earth' || spell.id === 'natures_mend')
  ) {
    scaled *= 1.12;
  }

  // Royal Paladin Promotion + Radiant Lantern + Windwalker Set + Diagonal Duelist Crit Chance (1.6x damage)!
  const totalCrit = Math.min(0.95, stats.critChance + bonusCritChance);
  let crit = false;
  if (spell.group === 'attack' && totalCrit > 0 && sim.rng.chance(totalCrit)) {
    scaled *= 1.6;
    crit = true;
  }

  return { amount: Math.round(scaled), crit };
}

/**
 * Wallbreaker Detonation Keystone:
 * Hitting your own Arcane Wall or Briar Wall with Fireball, Waves, or Cleave detonates it
 * in a 110px shrapnel explosion (2.2x spell power + Burn / Chill)!
 */
function tryDetonateWallbreaker(
  sim: GameSimulation,
  spell: SpellDef,
  matcher: (wx: number, wy: number) => boolean,
): void {
  if ((sim.player.upgradeStacks['keystone_wallbreaker'] ?? 0) <= 0) return;
  if (sim.map.tempWalls.length === 0) return;

  const toDetonate = sim.map.tempWalls.filter((w) => matcher(w.x, w.y));
  if (toDetonate.length === 0) return;

  const blastRadius = 110;
  for (const wall of toDetonate) {
    const removed = sim.map.removeTempWall(wall.id);
    if (!removed) continue;
    const isBriar = removed.kind === 'wild_growth';
    // Use the triggering spell's element so Arcane Wall Rune blasts work against Fire-immune bosses too!
    const blastElem = spell.element;
    const { amount: baseDmg, crit } = rollSpellPower(sim, spell);
    // Aligned 1:1 with Wallbreaker Detonation tooltip (2.2x shrapnel blast!)
    const blastDmg = Math.max(48, Math.round(baseDmg * 2.2));

    tryBreakBarrelsInArea(sim, removed.x, removed.y, blastRadius);
    const hitMobs: MonsterEntity[] = [];
    sim.spatialHash.queryRadius(removed.x, removed.y, blastRadius, hitMobs);
    for (const m of hitMobs) {
      if (m.hp <= 0) continue;
      const ang = Math.atan2(m.y - removed.y, m.x - removed.x);
      const dealt = applyDamageToMonster(sim, m, blastDmg, blastElem, ang, 170, crit, true);
      if (dealt > 0) {
        if (isBriar) {
          applyStatus(m.statuses, 'chill', 3.2, 0.35);
        } else {
          applyStatus(m.statuses, 'burn', 4.0, 16);
        }
      }
    }

    sim.emit({
      type: 'keystone_proc',
      keystoneId: 'keystone_wallbreaker',
      name: 'WALLBREAKER BLAST!',
      x: removed.x,
      y: removed.y,
      colorHex: isBriar ? '#38bdf8' : '#f97316',
      range: blastRadius,
    });
  }
}

function executeSpellEffect(
  sim: GameSimulation,
  spell: SpellDef,
  aimAngle: number,
  targetX: number,
  targetY: number,
): void {
  const player = sim.player;
  const stats = computePlayerStats(player);

  // Compute effective range / spread with upgrades & Inferno Spellblade Battle-Mage conversion
  const cleaveUp = player.upgradeStacks['cleave_reach'] ?? 0;
  const waveUp = player.upgradeStacks['wave_mastery'] ?? 0;
  const isSpellbladeNova =
    stats.activeUniques.includes('inferno_spellblade') &&
    (spell.id === 'fire_wave' || spell.id === 'storm_wave');
  const effShape = isSpellbladeNova ? 'radial' : spell.shape;
  const baseRange =
    spell.id === 'whirlwind_cleave' || spell.id === 'fierce_cleave' || spell.id === 'front_sweep'
      ? spell.range * (1 + cleaveUp * 0.18)
      : spell.range;
  const effRange = isSpellbladeNova
    ? Math.max(96, Math.round(baseRange * 0.58))
    : spell.group === 'attack' && !spell.runeItemId && stats.spellRangeMult < 1
      ? Math.max(76, Math.round(baseRange * stats.spellRangeMult))
      : baseRange;
  const effSpread =
    spell.id === 'fire_wave' || spell.id === 'storm_wave'
      ? spell.spread * (1 + waveUp * 0.18)
      : spell.spread;

  const heavy =
    spell.id === 'fierce_cleave' ||
    spell.id === 'execution_strike' ||
    spell.id === 'inferno_nova' ||
    spell.id === 'sky_tempest' ||
    spell.id === 'judgment_rain' ||
    spell.id === 'eternal_winter' ||
    spell.id === 'wrath_of_roots' ||
    spell.id === 'rune_death';

  // Weapon/spell-aware hero animation kinematics (recoil kickback, 360° whirlwind spin, cast-raise pulse!)
  if (spell.group === 'attack') {
    player.attackRecoilTimer = 0.24;
    player.attackAngle = aimAngle;
    player.attackAnimKind =
      spell.id === 'whirlwind_cleave' || spell.id === 'fierce_cleave'
        ? 'spin'
        : spell.shape === 'projectile' ||
            spell.shape === 'beam' ||
            spell.shape === 'cone' ||
            spell.shape === 'aoe_cursor'
          ? 'ranged'
          : 'melee';
  } else {
    player.attackRecoilTimer = 0.22;
    player.attackAngle = aimAngle;
    player.attackAnimKind = 'cast';
  }

  sim.emit({
    type: 'spell_cast',
    spellId: spell.id,
    shout: spell.shout,
    x: player.x,
    y: player.y,
    aimAngle,
    targetX,
    targetY,
    shape: effShape,
    range: effRange,
    spread: effSpread,
    colorHex: spell.colorHex,
    glowHex: spell.glowHex,
    heavy,
    element: spell.element,
  });

  if (spell.cleansesParalyze) {
    removeStatus(player.statuses, 'paralyze');
  }
  if (spell.cleansesPoison) {
    removeStatus(player.statuses, 'poison');
    if (spell.id === 'cure_poison') {
      // Purify cleanses all major dungeon afflictions!
      removeStatus(player.statuses, 'burn');
      removeStatus(player.statuses, 'drunk');
      removeStatus(player.statuses, 'paralyze');
    }
  }
  if (spell.id === 'lantern_light') {
    // Radiant Lantern immediately reveals invisible Shadow Warlocks within 320px!
    for (const m of sim.monsters) {
      if (m.hp > 0 && hasStatus(m.statuses, 'invisible')) {
        if (Math.hypot(m.x - player.x, m.y - player.y) <= 320) {
          removeStatus(m.statuses, 'invisible');
        }
      }
    }
  }

  if (spell.shape === 'self') {
    if (spell.maxPower > 0) {
      const { amount: healAmount } = rollSpellPower(sim, spell);
      player.hp = Math.min(stats.maxHp, player.hp + healAmount);
      sim.emit({ type: 'heal', target: 'player', x: player.x, y: player.y, amount: healAmount });
    }
    if (spell.appliesStatus) {
      const wildUp = player.upgradeStacks['wild_sustain'] ?? 0;
      const mag =
        spell.appliesStatus.type === 'regen' && wildUp > 0
          ? Math.round(spell.appliesStatus.magnitude * (1 + wildUp * 0.25))
          : spell.appliesStatus.magnitude;
      applyStatus(player.statuses, spell.appliesStatus.type, spell.appliesStatus.duration, mag);
      if (spell.appliesStatus.type === 'magic_shield') {
        player.arcaneBarrierMax = stats.arcaneBarrierCap;
        player.arcaneBarrier = stats.arcaneBarrierCap;
        player.arcaneBarrierDepleted = false;
      }
    }
    return;
  }

  if (spell.selfStatus) {
    applyStatus(
      player.statuses,
      spell.selfStatus.type,
      spell.selfStatus.duration,
      spell.selfStatus.magnitude,
    );
  }

  const nearby: MonsterEntity[] = [];
  const frostUp = player.upgradeStacks['frost_mastery'] ?? 0;

  if (effShape === 'radial') {
    tryBreakBarrelsInArea(sim, player.x, player.y, effRange);
    tryDetonateWallbreaker(sim, spell, (wx, wy) => Math.hypot(wx - player.x, wy - player.y) <= effRange + 20);
    sim.spatialHash.queryRadius(player.x, player.y, effRange, nearby);
    let spellbladeSiphonDmg = 0;
    for (const m of nearby) {
      const angle = Math.atan2(m.y - player.y, m.x - player.x);
      const diagBonus = evaluateDiagonalDuelist(sim, m);
      const rolled = rollSpellPower(sim, spell, diagBonus);
      const dmg = isSpellbladeNova ? Math.round(rolled.amount * 1.7) : rolled.amount;
      const crit = rolled.crit;
      const kb =
        spell.knockback ??
        (spell.id === 'fierce_cleave'
          ? 210
          : spell.id === 'sky_tempest' ||
              spell.id === 'inferno_nova' ||
              spell.id === 'eternal_winter' ||
              spell.id === 'wrath_of_roots'
            ? 150
            : 120);
      const dealt = applyDamageToMonster(sim, m, dmg, spell.element, angle, kb, crit, true);
      if (dealt > 0) {
        if (isSpellbladeNova) spellbladeSiphonDmg += dealt;
        if (spell.element === 'earth') {
          applyStatus(m.statuses, 'resist_shred', 5.0, 0.2);
        }
        if (spell.id === 'inferno_nova') {
          applyStatus(m.statuses, 'burn', 4.5, Math.max(18, Math.round(dmg * 0.22)));
        }
        if (spell.appliesStatus) {
          const mag =
            spell.appliesStatus.type === 'chill'
              ? Math.min(0.65, spell.appliesStatus.magnitude + frostUp * 0.06)
              : spell.appliesStatus.magnitude;
          applyStatus(m.statuses, spell.appliesStatus.type, spell.appliesStatus.duration, mag);
        }
      }
    }
    if (isSpellbladeNova && spellbladeSiphonDmg > 0) {
      const gained = Math.max(10, Math.round(spellbladeSiphonDmg * 0.12));
      player.arcaneBarrierMax = stats.arcaneBarrierCap;
      player.arcaneBarrier = Math.min(stats.arcaneBarrierCap, (player.arcaneBarrier ?? 0) + gained);
      applyStatus(player.statuses, 'magic_shield', 6.0, 1);
    }
    return;
  }

  if (effShape === 'cone') {
    tryBreakBarrelsInArea(
      sim,
      player.x + Math.cos(aimAngle) * (effRange * 0.55),
      player.y + Math.sin(aimAngle) * (effRange * 0.55),
      effRange * 0.55,
    );
    tryDetonateWallbreaker(sim, spell, (wx, wy) => {
      const d = Math.hypot(wx - player.x, wy - player.y);
      if (d > effRange + 24) return false;
      const ang = Math.atan2(wy - player.y, wx - player.x);
      return Math.abs(normalizeAngle(ang - aimAngle)) <= effSpread + 0.16;
    });
    sim.spatialHash.queryRadius(player.x, player.y, effRange, nearby);
    for (const m of nearby) {
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const angleToM = Math.atan2(dy, dx);
      const delta = Math.abs(normalizeAngle(angleToM - aimAngle));
      if (delta <= effSpread) {
        if (!sim.map.hasLineOfSight(player.x, player.y, m.x, m.y)) continue;
        const diagBonus = evaluateDiagonalDuelist(sim, m);
        const { amount: dmg, crit } = rollSpellPower(sim, spell, diagBonus);
        const dealt = applyDamageToMonster(sim, m, dmg, spell.element, angleToM, 90, crit, true);
        if (dealt > 0) {
          if (spell.element === 'earth') {
            applyStatus(m.statuses, 'resist_shred', 5.0, 0.2);
          }
          if (spell.appliesStatus) {
            const mag =
              spell.appliesStatus.type === 'chill'
                ? Math.min(0.65, spell.appliesStatus.magnitude + frostUp * 0.06)
                : spell.appliesStatus.magnitude;
            applyStatus(m.statuses, spell.appliesStatus.type, spell.appliesStatus.duration, mag);
          }
        }
      }
    }
    return;
  }

  if (spell.shape === 'beam') {
    const endX = player.x + Math.cos(aimAngle) * effRange;
    const endY = player.y + Math.sin(aimAngle) * effRange;
    sim.spatialHash.queryRadius(
      (player.x + endX) * 0.5,
      (player.y + endY) * 0.5,
      effRange * 0.55 + effSpread,
      nearby,
    );
    for (const m of nearby) {
      const distSq = pointToSegmentDistSq(m.x, m.y, player.x, player.y, endX, endY);
      const hitRad = effSpread + m.radius;
      if (distSq <= hitRad * hitRad) {
        if (!sim.map.hasLineOfSight(player.x, player.y, m.x, m.y)) continue;
        const diagBonus = evaluateDiagonalDuelist(sim, m);
        const { amount: dmg, crit } = rollSpellPower(sim, spell, diagBonus);
        applyDamageToMonster(sim, m, dmg, spell.element, aimAngle, 85, crit, true);
      }
    }
    return;
  }

  if (spell.shape === 'aoe_cursor') {
    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const dist = Math.hypot(dx, dy);
    const cx = dist > effRange ? player.x + (dx / dist) * effRange : targetX;
    const cy = dist > effRange ? player.y + (dy / dist) * effRange : targetY;

    tryBreakBarrelsInArea(sim, cx, cy, effSpread);
    tryDetonateWallbreaker(sim, spell, (wx, wy) => Math.hypot(wx - cx, wy - cy) <= effSpread + 24);
    sim.spatialHash.queryRadius(cx, cy, effSpread, nearby);
    for (const m of nearby) {
      const angle = Math.atan2(m.y - cy, m.x - cx);
      const diagBonus = evaluateDiagonalDuelist(sim, m);
      const { amount: dmg, crit } = rollSpellPower(sim, spell, diagBonus);
      const dealt = applyDamageToMonster(sim, m, dmg, spell.element, angle, spell.knockback ?? 110, crit, true);
      if (dealt > 0 && spell.appliesStatus) {
        applyStatus(
          m.statuses,
          spell.appliesStatus.type,
          spell.appliesStatus.duration,
          spell.appliesStatus.magnitude,
        );
      }
    }
    return;
  }

  if (spell.shape === 'projectile') {
    const count = spell.projectileCount ?? 1;
    const fanHalf = count > 1 ? 0.24 : 0;
    const speed =
      spell.id === 'rune_death'
        ? 540
        : spell.id === 'spirit_lance' || spell.id === 'piercing_volley'
          ? 530
          : spell.id === 'axe_throw'
            ? 460
            : 490;
    const kind =
      spell.id === 'rune_death'
        ? 'sd'
        : spell.id === 'axe_throw'
          ? 'weapon_throw'
          : spell.id === 'spirit_lance' || spell.id === 'piercing_volley'
            ? 'arrow'
            : 'bolt';
    const projStatus = spell.appliesStatus
      ? {
          ...spell.appliesStatus,
          magnitude:
            spell.appliesStatus.type === 'chill'
              ? Math.min(0.65, spell.appliesStatus.magnitude + frostUp * 0.06)
              : spell.appliesStatus.magnitude,
        }
      : undefined;

    const volleyCastId = count > 1 ? sim.allocateVolleyCastId() : undefined;

    const blockPierce = stats.activeUniques.includes('whispering_caltrop_quiver');
    const canPierce = Boolean(spell.piercing) && !blockPierce;
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const shotAngle = aimAngle + frac * fanHalf * 2;
      const { amount: dmg, crit } = rollSpellPower(sim, spell);
      sim.spawnProjectile({
        owner: 'player',
        x: player.x,
        y: player.y,
        vx: Math.cos(shotAngle) * speed,
        vy: Math.sin(shotAngle) * speed,
        radius: spell.spread,
        damage: dmg,
        element: spell.element,
        remainingDist: effRange,
        colorHex: spell.colorHex,
        glowHex: spell.glowHex,
        kind,
        piercing: canPierce,
        hitIds: canPierce ? [] : undefined,
        volleyCastId,
        crit,
        appliesStatus: projStatus,
      });
    }
  }
}

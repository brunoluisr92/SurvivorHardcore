import { getItemDef } from '../data/items';
import { getSpellDef } from '../data/spells';
import type { SpellDef } from '../data/types';
import {
  applyDamageToMonster,
  applyStatus,
  computePlayerStats,
  hasStatus,
  removeStatus,
} from './combat';
import type { GameSimulation } from './engine';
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
    player.groupCooldowns.potion = 1.0 * stats.cooldownMult;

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
    return def?.category === 'equipment' && def.slot === 'ring';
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
    type: 'server_log',
    tone: 'system',
    text: `Equipped ${ringDef?.name ?? nextRingId}.`,
  });
  return 'executed';
}

export function tryCastSpell(
  sim: GameSimulation,
  spellId: string,
  aimWorldX: number,
  aimWorldY: number,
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

  // Iron Guard halts attack spells while guarding (prevents 60% DR full-DPS exploit)
  if (spell.group === 'attack' && hasStatus(player.statuses, 'iron_guard')) {
    sim.emitCastFailed('guarded', 'GUARDING!');
    return 'unavailable';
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

  if (player.mana < manaCost) {
    sim.emitCastFailed('no_mana', 'NO MANA!');
    return 'unavailable';
  }

  // Tile wall placement validation before consuming charge
  let targetX = aimWorldX;
  let targetY = aimWorldY;
  const aimAngle = Math.atan2(aimWorldY - player.y, aimWorldX - player.x);

  if (spell.shape === 'tile_wall') {
    const dx = aimWorldX - player.x;
    const dy = aimWorldY - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > spell.range) {
      targetX = player.x + (dx / dist) * spell.range;
      targetY = player.y + (dy / dist) * spell.range;
    }
    const wallKind = spell.wallKind ?? 'magic_wall';
    const wildUp = player.upgradeStacks['wild_sustain'] ?? 0;
    const duration = wallKind === 'wild_growth' ? 9.0 * (1 + wildUp * 0.25) : 8.0;
    const wall = sim.map.placeTempWall(targetX, targetY, duration, wallKind);
    if (!wall) return 'unavailable';
    targetX = wall.x;
    targetY = wall.y;
  }

  // Spend mana & rune charges, train Magic Level
  player.mana -= manaCost;
  if (manaCost > 0) {
    player.magicLevel += manaCost * 0.0045;
  }
  if (spell.runeItemId) {
    consumeBackpackItem(sim, spell.runeItemId, 1);
  }

  // Apply cooldown group + per-spell cooldown
  player.groupCooldowns[spell.group] = spell.groupCooldown * stats.cooldownMult;
  player.spellCooldowns[effectiveSpellId] = spell.cooldown * stats.cooldownMult;

  executeSpellEffect(sim, spell, aimAngle, targetX, targetY);
  return 'executed';
}

function rollSpellPower(sim: GameSimulation, spell: SpellDef): number {
  const player = sim.player;
  const stats = computePlayerStats(player);
  const base = sim.rng.range(spell.minPower, spell.maxPower);
  const weaponSkill = player.vocationId === 'paladin' ? stats.distanceSkill : stats.meleeSkill;
  let scaled = base + stats.magicLevel * spell.mlScaling + weaponSkill * spell.skillScaling;

  // Blood Rage bonus for physical melee spells
  if (spell.element === 'physical' && hasStatus(player.statuses, 'blood_rage')) {
    scaled *= 1.38;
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
      spell.id === 'fierce_cleave') &&
    cleaveUp > 0
  ) {
    scaled *= 1 + cleaveUp * 0.15;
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
    scaled *= 1 + frostUp * 0.2;
  }

  const wildUp = player.upgradeStacks['wild_sustain'] ?? 0;
  if (spell.id === 'natures_mend' && wildUp > 0) {
    scaled *= 1 + wildUp * 0.25;
  }

  return Math.round(scaled);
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

  // Compute effective range / spread with upgrades
  const cleaveUp = player.upgradeStacks['cleave_reach'] ?? 0;
  const waveUp = player.upgradeStacks['wave_mastery'] ?? 0;
  const effRange =
    spell.id === 'whirlwind_cleave' || spell.id === 'fierce_cleave' || spell.id === 'front_sweep'
      ? spell.range * (1 + cleaveUp * 0.18)
      : spell.range;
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

  sim.emit({
    type: 'spell_cast',
    spellId: spell.id,
    shout: spell.shout,
    x: player.x,
    y: player.y,
    aimAngle,
    targetX,
    targetY,
    shape: spell.shape,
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
  }

  if (spell.shape === 'self') {
    if (spell.maxPower > 0) {
      const healAmount = rollSpellPower(sim, spell);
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

  if (spell.shape === 'radial') {
    sim.spatialHash.queryRadius(player.x, player.y, effRange, nearby);
    for (const m of nearby) {
      const angle = Math.atan2(m.y - player.y, m.x - player.x);
      const dmg = rollSpellPower(sim, spell);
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
      const dealt = applyDamageToMonster(sim, m, dmg, spell.element, angle, kb, heavy);
      if (dealt > 0 && spell.appliesStatus) {
        const mag =
          spell.appliesStatus.type === 'chill'
            ? Math.min(0.65, spell.appliesStatus.magnitude + frostUp * 0.06)
            : spell.appliesStatus.magnitude;
        applyStatus(m.statuses, spell.appliesStatus.type, spell.appliesStatus.duration, mag);
      }
    }
    return;
  }

  if (spell.shape === 'cone') {
    sim.spatialHash.queryRadius(player.x, player.y, effRange, nearby);
    for (const m of nearby) {
      const dx = m.x - player.x;
      const dy = m.y - player.y;
      const angleToM = Math.atan2(dy, dx);
      const delta = Math.abs(normalizeAngle(angleToM - aimAngle));
      if (delta <= effSpread) {
        if (!sim.map.hasLineOfSight(player.x, player.y, m.x, m.y)) continue;
        const dmg = rollSpellPower(sim, spell);
        const dealt = applyDamageToMonster(sim, m, dmg, spell.element, angleToM, 90, false);
        if (dealt > 0 && spell.appliesStatus) {
          const mag =
            spell.appliesStatus.type === 'chill'
              ? Math.min(0.65, spell.appliesStatus.magnitude + frostUp * 0.06)
              : spell.appliesStatus.magnitude;
          applyStatus(m.statuses, spell.appliesStatus.type, spell.appliesStatus.duration, mag);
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
        const dmg = rollSpellPower(sim, spell);
        applyDamageToMonster(sim, m, dmg, spell.element, aimAngle, 85, false);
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

    sim.spatialHash.queryRadius(cx, cy, effSpread, nearby);
    for (const m of nearby) {
      const angle = Math.atan2(m.y - cy, m.x - cx);
      const dmg = rollSpellPower(sim, spell);
      applyDamageToMonster(sim, m, dmg, spell.element, angle, spell.knockback ?? 110, heavy);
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

    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) - 0.5 : 0;
      const shotAngle = aimAngle + frac * fanHalf * 2;
      const dmg = rollSpellPower(sim, spell);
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
        piercing: spell.piercing,
        hitIds: spell.piercing ? [] : undefined,
        volleyCastId,
        appliesStatus: projStatus,
      });
    }
  }
}

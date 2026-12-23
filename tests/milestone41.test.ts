import { describe, expect, it } from 'vitest';
import { getFloorDef } from '../src/data/floors';
import { computeSealModifiers, sanitizeSeals } from '../src/data/seals';
import { getActiveRelicSets } from '../src/data/sets';
import { tryCastSpell } from '../src/sim/casting';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus, computePlayerStats } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { DungeonMap, TILE_WALL } from '../src/sim/mapGrid';

function wallFingerprint(map: DungeonMap): string {
  const coords: string[] = [];
  for (let ty = 1; ty < map.heightTiles - 1; ty++) {
    for (let tx = 1; tx < map.widthTiles - 1; tx++) {
      if (map.tiles[ty * map.widthTiles + tx] === TILE_WALL) {
        coords.push(`${tx},${ty}`);
      }
    }
  }
  return coords.join('|');
}

describe('Milestone 4.1 — Seeded 4-Biome Procedural Maps', () => {
  it('generates 4 structurally distinct biome layouts with clear center spawn zones', () => {
    const maps = [1, 2, 3, 4].map((fl) => new DungeonMap(getFloorDef(fl), 12345));
    const fps = new Set(maps.map(wallFingerprint));
    expect(fps.size).toBe(4);

    for (const map of maps) {
      const cx = Math.floor(map.widthTiles / 2);
      const cy = Math.floor(map.heightTiles / 2);
      for (let dy = -3; dy <= 3; dy++) {
        for (let dx = -3; dx <= 3; dx++) {
          expect(map.isTileBlocked(cx + dx, cy + dy)).toBe(false);
        }
      }
      expect(map.spawnAnchors.length).toBeGreaterThanOrEqual(8);
      expect(map.torches.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('varies interior layouts across different seeds deterministically', () => {
    const a = new DungeonMap(getFloorDef(1), 101);
    const b = new DungeonMap(getFloorDef(1), 99991);
    const aRepeat = new DungeonMap(getFloorDef(1), 101);
    expect(wallFingerprint(a)).toBe(wallFingerprint(aRepeat));
    expect(wallFingerprint(a)).not.toBe(wallFingerprint(b));
  });
});

describe('Milestone 4.1 — Build-Warping Golden Keystones', () => {
  it('Wallbreaker Detonation shatters own Arcane Wall on Fireball cast and blasts nearby foes', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 42 });
    sim.player.upgradeStacks['keystone_wallbreaker'] = 1;
    const wall = sim.map.placeTempWall(sim.player.x + 64, sim.player.y, 8, 'magic_wall');
    expect(wall).not.toBeNull();

    const target = sim.spawnMonster('cyclops', wall!.x + 48, wall!.y);
    const hpBefore = target.hp;
    sim.spatialHash.clear();
    sim.spatialHash.insert(target);

    const res = tryCastSpell(sim, 'rune_fireball', wall!.x, wall!.y, true);
    expect(res).toBe('executed');
    expect(sim.map.tempWalls.length).toBe(0);
    expect(target.hp).toBeLessThan(hpBefore);

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'keystone_proc' && e.keystoneId === 'keystone_wallbreaker')).toBe(true);
  });

  it('Frost Shatter detonates a Chilled enemy on death to damage nearby monsters', () => {
    const sim = new GameSimulation({ vocationId: 'druid', seed: 77 });
    sim.player.upgradeStacks['keystone_frost_shatter'] = 1;
    const primary = sim.spawnMonster('skeleton', sim.player.x + 80, sim.player.y);
    const bystander = sim.spawnMonster('cyclops', primary.x + 50, primary.y);
    applyStatus(primary.statuses, 'chill', 4, 0.35);
    const bystanderHpBefore = bystander.hp;

    sim.spatialHash.clear();
    sim.spatialHash.insert(primary);
    sim.spatialHash.insert(bystander);

    applyDamageToMonster(sim, primary, primary.maxHp + 50, 'ice', 0, 0, false);
    expect(bystander.hp).toBeLessThan(bystanderHpBefore);

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'keystone_proc' && e.keystoneId === 'keystone_frost_shatter')).toBe(true);
  });

  it('Bastion Riposte triggers a 90px retaliatory steel shockwave on Shield Block', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 19,
      carriedEquipment: { shield: 'aegis_greatshield' },
    });
    sim.player.upgradeStacks['keystone_bastion_riposte'] = 1;
    sim.player.shieldingSkill = 60;
    const mob = sim.spawnMonster('skeleton', sim.player.x + 40, sim.player.y);
    const hpBefore = mob.hp;
    sim.spatialHash.clear();
    sim.spatialHash.insert(mob);

    // Small melee hit guaranteed to be blocked by Aegis Greatshield + 60 Shielding
    const dealt = applyDamageToPlayer(sim, 8, 'physical', true, 'Orc');
    expect(dealt).toBe(0);
    expect(mob.hp).toBeLessThan(hpBefore);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'keystone_proc' && e.keystoneId === 'keystone_bastion_riposte')).toBe(true);
  });

  it("Executioner's Momentum resets combat spell CDs and restores 35% Mana on Elite kill", () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 55 });
    sim.player.upgradeStacks['keystone_executioner_momentum'] = 1;
    sim.player.spellCooldowns['whirlwind_cleave'] = 4.2;
    sim.player.groupCooldowns.attack = 1.0;
    sim.player.mana = 10;

    const elite = sim.spawnEliteMonster('skeleton', sim.player.x + 50, sim.player.y, 'hasted');
    applyDamageToMonster(sim, elite, elite.maxHp + 100, 'physical', 0, 0, false);

    expect(sim.player.spellCooldowns['whirlwind_cleave']).toBeUndefined();
    expect(sim.player.groupCooldowns.attack).toBe(0);
    expect(sim.player.mana).toBeGreaterThanOrEqual(10 + Math.round(sim.player.maxMana * 0.35) - 1);
  });

  it('Blood Pact Frenzy triggers below 40% HP and stays active until healed above 65% HP', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 108 });
    sim.player.upgradeStacks['keystone_blood_pact'] = 1;
    sim.player.hp = Math.floor(sim.player.maxHp * 0.35);

    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: sim.player.x + 40, aimWorldY: sim.player.y, actions: [] },
      FIXED_DT,
    );
    expect(sim.player.bloodPactActive).toBe(true);
    expect(computePlayerStats(sim.player).attackSpeedMult).toBeGreaterThanOrEqual(1.35);

    // Healing to 55% keeps Blood Frenzy active (hysteresis)
    sim.player.hp = Math.floor(sim.player.maxHp * 0.55);
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: sim.player.x + 40, aimWorldY: sim.player.y, actions: [] },
      FIXED_DT,
    );
    expect(sim.player.bloodPactActive).toBe(true);

    // Healing above 65% calms Blood Frenzy
    sim.player.hp = Math.ceil(sim.player.maxHp * 0.72);
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: sim.player.x + 40, aimWorldY: sim.player.y, actions: [] },
      FIXED_DT,
    );
    expect(sim.player.bloodPactActive).toBe(false);
  });

  it('guarantees at least 1 Golden Keystone card on milestone level 3', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 9, startingLevel: 2 });
    sim.player.xp = sim.player.xpToNext - 1;
    const rat = sim.spawnMonster('rat', sim.player.x + 40, sim.player.y);
    applyDamageToMonster(sim, rat, 999, 'physical', 0, 0, false);

    expect(sim.player.level).toBe(3);
    expect(sim.phase).toBe('level_up');
    expect(sim.pendingUpgradeChoices.some((u) => u.isKeystone)).toBe(true);
  });
});

describe('Milestone 4.1 — 2-Piece Relic Sets & Abyssal Seal Contracts', () => {
  it('activates 2-Piece Relic Set bonuses accurately across all 4 sets', () => {
    expect(getActiveRelicSets({ weapon: 'fire_sword', shield: 'dragon_shield' })).toContain('dragonscale_vanguard');
    expect(getActiveRelicSets({ shield: 'vampire_shield', ring: 'stealth_ring' })).toContain('sovereign_of_night');
    expect(getActiveRelicSets({ weapon: 'scepter_of_storms', ring: 'energy_ring' })).toContain('tempest_archmage');
    expect(getActiveRelicSets({ boots: 'boots_of_haste', weapon: 'elven_crossbow' })).toContain('windwalker_ranger');

    const sim = new GameSimulation({
      vocationId: 'paladin',
      carriedEquipment: { boots: 'boots_of_haste', weapon: 'elven_crossbow' },
      seed: 33,
    });
    const stats = computePlayerStats(sim.player);
    expect(stats.activeSets).toContain('windwalker_ranger');
    expect(stats.critChance).toBeGreaterThanOrEqual(0.15);
    expect(stats.weaponRangeMult).toBeCloseTo(1.2, 2);
  });

  it('migrates legacy seal IDs cleanly into the 5 Lethal Cursed Seals with zero hidden player buffs', () => {
    // Legacy saved IDs migrate cleanly to the 5 Milestone 6.0B Lethal Cursed Seals
    const migrated = sanitizeSeals(['tight_box', 'arcane_drought', 'pitch_black', 'blood_moon']);
    expect(migrated).toEqual([
      'seal_hunter',
      'seal_siphoned_blood',
      'seal_closing_dark',
      'seal_backspawn',
    ]);

    const sim = new GameSimulation({
      vocationId: 'knight',
      activeSeals: ['seal_hunter', 'seal_siphoned_blood', 'seal_closing_dark'],
      seed: 88,
    });
    // Zero hidden player buffs: Radiant Lantern gives its normal +8% crit (not hidden +12% seal buff)
    applyStatus(sim.player.statuses, 'light', 20, 1);
    expect(computePlayerStats(sim.player).critChance).toBeCloseTo(0.08, 2);

    // Zero hidden MP-on-kill handout under Seal of Siphoned Blood
    sim.player.mana = 20;
    const rat = sim.spawnMonster('rat', sim.player.x + 40, sim.player.y);
    applyDamageToMonster(sim, rat, 999, 'physical', 0, 0, false);
    expect(sim.player.mana).toBeLessThan(25);

    // Seal sanitizer supports up to 5 stacked Lethal Cursed Seals & stacks multipliers cleanly
    expect(
      sanitizeSeals([
        'seal_hunter',
        'seal_backspawn',
        'seal_siphoned_blood',
        'seal_enraged_sovereign',
        'seal_closing_dark',
      ]),
    ).toHaveLength(5);
    const mods = computeSealModifiers(['seal_hunter', 'seal_siphoned_blood', 'seal_enraged_sovereign']);
    expect(mods.goldMult).toBeGreaterThan(2.0);
    expect(mods.xpMult).toBeGreaterThan(1.5);
    expect(mods.healAndBarrierMult).toBeCloseTo(0.55, 2);
    expect(mods.bossHpMult).toBeCloseTo(1.4, 2);
  });
});

import { describe, expect, it } from 'vitest';
import { getFloorDef } from '../src/data/floors';
import { tryCastSpell } from '../src/sim/casting';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus, computePlayerStats, hasStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { bankRunLootToDepot, createDefaultDepot } from '../src/storage/persistence';

describe('Milestone 2.2 — 4-Floor Biomes, Promotions, Runes & Sanctuary Blessings', () => {
  it('progresses through all 4 distinct Biome Floors and initializes Waypoint baseline levels', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 301 });
    expect(sim.floor.biome).toBe('catacombs');
    expect(sim.floor.bossId).toBe('cinderlord');

    sim.descendDeeper();
    expect(sim.floor.floorNumber).toBe(2);
    expect(sim.floor.biome).toBe('necropolis');
    expect(sim.floor.bossId).toBe('arch_lich');

    sim.descendDeeper();
    expect(sim.floor.floorNumber).toBe(3);
    expect(sim.floor.biome).toBe('caldera');
    expect(sim.floor.bossId).toBe('pyre_wyrm');

    sim.descendDeeper();
    expect(sim.floor.floorNumber).toBe(4);
    expect(sim.floor.biome).toBe('sanctum');
    expect(sim.floor.bossId).toBe('abyssal_overlord');

    // Waypoint start on Floor -3 starts at Lv.7 with spells up to Lv.7 unlocked
    const wpSim = new GameSimulation({ vocationId: 'druid', floorNumber: 3, seed: 302 });
    expect(wpSim.floor.biome).toBe('caldera');
    expect(wpSim.player.level).toBe(7);
    expect(wpSim.player.unlockedSpells).toContain('eternal_winter');
    expect(getFloorDef(4).name).toBe('Abyssal Sanctum');
  });

  it('grants Elite Knight 3-target shield cap, Master Sorcerer -15% CD, and Royal Paladin range/crit', () => {
    const ek = new GameSimulation({ vocationId: 'knight', isPromoted: true, seed: 303 });
    const ekStats = computePlayerStats(ek.player);
    expect(ekStats.maxShieldTargets).toBe(3);

    // 3 melee hits must NOT trigger Shield Break on Elite Knight; 4th hit triggers it!
    ek.drainEvents();
    applyDamageToPlayer(ek, 5, 'physical', true, 'Rat');
    applyDamageToPlayer(ek, 5, 'physical', true, 'Rat');
    applyDamageToPlayer(ek, 5, 'physical', true, 'Rat');
    expect(ek.drainEvents().some((e) => e.type === 'shield_broken')).toBe(false);
    applyDamageToPlayer(ek, 5, 'physical', true, 'Rat');
    expect(ek.drainEvents().some((e) => e.type === 'shield_broken')).toBe(true);

    const ms = new GameSimulation({ vocationId: 'sorcerer', isPromoted: true, seed: 304 });
    const baseSorc = new GameSimulation({ vocationId: 'sorcerer', isPromoted: false, seed: 304 });
    expect(computePlayerStats(ms.player).cooldownMult).toBeLessThan(
      computePlayerStats(baseSorc.player).cooldownMult,
    );

    const rp = new GameSimulation({ vocationId: 'paladin', isPromoted: true, seed: 305 });
    const rpStats = computePlayerStats(rp.player);
    expect(rpStats.weaponRangeMult).toBe(1.2);
    expect(rpStats.critChance).toBe(0.12);
  });

  it('casts Frost Nova Rune (chilling Fire-immune Magma Elemental) and Vitality Rune (cleansing Paralyze)', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 306,
      carriedBackpack: [
        { itemId: 'rune_frost_nova', count: 2 },
        { itemId: 'rune_vitality', count: 2 },
      ],
    });
    const magma = sim.spawnMonster('magma_elemental', sim.player.x + 80, sim.player.y);
    const startHp = magma.hp;

    const r1 = tryCastSpell(sim, 'rune_frost_nova', magma.x, magma.y);
    expect(r1).toBe('executed');
    expect(magma.hp).toBeLessThan(startHp);
    expect(hasStatus(magma.statuses, 'chill')).toBe(true);

    sim.player.hp = 40;
    applyStatus(sim.player.statuses, 'paralyze', 4, 0.45);
    const r2 = tryCastSpell(sim, 'rune_vitality', sim.player.x, sim.player.y);
    expect(r2).toBe('executed');
    expect(sim.player.hp).toBeGreaterThan(150);
    expect(hasStatus(sim.player.statuses, 'paralyze')).toBe(false);
  });

  it('supports Stealth Ring vs Tier 1-2 mobs and reveals invisible Shadow Warlocks on AoE damage', () => {
    const sim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 307,
      carriedEquipment: { ring: 'stealth_ring' },
    });
    expect(computePlayerStats(sim.player).grantsStealth).toBe(true);

    const warlock = sim.spawnMonster('shadow_warlock', sim.player.x + 80, sim.player.y);
    applyStatus(warlock.statuses, 'invisible', 3.4, 1);
    expect(hasStatus(warlock.statuses, 'invisible')).toBe(true);
    // Invisible Warlock cannot be auto-locked
    expect(sim.findNearestVisibleMonster(200)).toBeNull();

    // Taking AoE damage reveals the Shadow Warlock immediately!
    applyDamageToMonster(sim, warlock, 45, 'physical', 0, 0);
    expect(hasStatus(warlock.statuses, 'invisible')).toBe(false);
    expect(sim.findNearestVisibleMonster(200)?.id).toBe(warlock.id);
  });

  it('ignites Blessing of the Phoenix cheat-death spark and honors Blessing of Preservation banking', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 308,
      activeBlessings: ['phoenix', 'preservation', 'wisdom'],
    });
    expect(sim.player.phoenixSparkAvailable).toBe(true);
    sim.player.hp = 10;

    // Massive lethal hit triggers Phoenix Cheat-Death Spark instead of Hardcore death!
    applyDamageToPlayer(sim, 999, 'fire', false, 'Abyssal Overlord');
    expect(sim.phase).toBe('playing');
    expect(sim.player.phoenixSparkAvailable).toBe(false);
    expect(sim.player.hp).toBeGreaterThan(0);
    expect(sim.player.invulnTimer).toBeGreaterThanOrEqual(1.0);

    // Invulnerability blocks follow-up hit during grace window
    const hpAfterRevive = sim.player.hp;
    applyDamageToPlayer(sim, 500, 'fire', false, 'Abyssal Overlord');
    expect(sim.player.hp).toBe(hpAfterRevive);

    // After invuln expires, Preservation rescues 50% unbanked Gold + non-starter Weapon on death and clears blessings
    const baseDepot = {
      ...createDefaultDepot(),
      gold: 100,
      activeBlessings: ['phoenix', 'preservation'] as Array<'phoenix' | 'preservation'>,
    };
    const afterDeath = bankRunLootToDepot(
      baseDepot,
      200,
      { weapon: 'abyssal_blade', armor: 'runed_plate_armor' },
      [{ itemId: 'rune_death', count: 3 }],
      {
        vocationId: 'knight',
        level: 8,
        elapsedSeconds: 180,
        kills: 60,
        gold: 200,
        floorNumber: 2,
        bossDefeated: true,
        killerName: 'Arch-Lich Malakor',
      },
      false,
      { died: true, preservationActive: true },
    );
    expect(afterDeath.gold).toBe(200); // 100 + 50% of 200
    expect(afterDeath.stash.some((s) => s.itemId === 'abyssal_blade')).toBe(true);
    expect(afterDeath.stash.some((s) => s.itemId === 'runed_plate_armor')).toBe(false);
    expect(afterDeath.activeBlessings.length).toBe(0);
    expect(afterDeath.unlockedMaxFloor).toBe(3);
    expect(afterDeath.cinderlordDefeated).toBe(true);
    expect(FIXED_DT).toBeCloseTo(1 / 60);
  });
});

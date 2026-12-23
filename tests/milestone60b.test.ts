import { describe, expect, it } from 'vitest';
import {
  buildEndlessFloorDef,
  buildPinnacleFloorDef,
  getActiveTerrorizedBiome,
  PINNACLE_PORTALS,
} from '../src/data/endgame';
import { getFloorDef } from '../src/data/floors';
import { getItemDef } from '../src/data/items';
import { ABYSSAL_SEAL_LIST, computeSealModifiers, MAX_ACTIVE_SEALS } from '../src/data/seals';
import { applyDamageToMonster, computePlayerStats } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import { tryInteractNearestProp, updatePropProximityInteractions } from '../src/sim/props';
import {
  bankRunLootToDepot,
  createDefaultDepot,
  spendAbyssalKeys,
} from '../src/storage/persistence';

describe('Milestone 6.0B — Post-Floor-4 Endgame Triad & Post-Boss Sanctuary Guide', () => {
  it('builds Endless Abyssal Depths (-5, -6, -7...) cycling all 4 biomes with escalating threats and keys', () => {
    const f5 = getFloorDef(5);
    const f6 = getFloorDef(6);
    const f7 = getFloorDef(7);
    const f8 = getFloorDef(8);

    expect(f5.floorNumber).toBe(5);
    expect(f5.biome).toBe('catacombs');
    expect(f6.biome).toBe('necropolis');
    expect(f7.biome).toBe('caldera');
    expect(f8.biome).toBe('sanctum');
    expect(buildEndlessFloorDef(9).biome).toBe('catacombs');
    expect(f8.waves[0]!.maxAlive).toBeGreaterThan(f5.waves[0]!.maxAlive);

    // Killing an Endless Depth -5 Boss guarantees +1 Abyssal Key and spawns Priestess Lyssa (descent_shrine)
    const sim = new GameSimulation({ vocationId: 'sorcerer', floorNumber: 5, startingLevel: 20, seed: 405 });
    const boss = sim.spawnMonster(sim.floor.bossId, sim.player.x + 80, sim.player.y);
    boss.isBoss = true;
    sim.bossSpawned = true;
    applyDamageToMonster(sim, boss, boss.maxHp * 10, 'fire', 0, 0, false);

    expect(sim.bossDefeated).toBe(true);
    expect(sim.abyssalKeysEarned).toBeGreaterThanOrEqual(1);
    while (sim.phase === 'level_up' && sim.pendingUpgradeChoices.length > 0) {
      sim.applyUpgradeChoice(sim.pendingUpgradeChoices[0]!.id);
    }
    const guideProp = sim.props.find((p) => p.kind === 'descent_shrine' && p.state === 'intact');
    expect(guideProp).toBeDefined();

    // Walking onto the Sanctuary Guide opens the Shrine modal automatically
    sim.player.x = guideProp!.x;
    sim.player.y = guideProp!.y;
    for (let i = 0; i < 35; i++) {
      updatePropProximityInteractions(sim, 1 / 60);
      if (sim.phase === 'shrine') break;
    }
    expect(sim.phase).toBe('shrine');
  });

  it('rotates Terrorized Biomes deterministically every 20 minutes and scales threat & rewards', () => {
    const t0 = getActiveTerrorizedBiome(1_700_000_000_000);
    const t1 = getActiveTerrorizedBiome(1_700_000_000_000 + 20 * 60 * 1000);
    expect(t0.floorNumber).toBeGreaterThanOrEqual(1);
    expect(t0.floorNumber).toBeLessThanOrEqual(4);
    expect(t1.floorNumber).not.toBe(t0.floorNumber);
    expect(t0.bonusUniqueMult).toBeCloseTo(1.45, 2);

    const normalSim = new GameSimulation({ vocationId: 'knight', floorNumber: 1, startingLevel: 18, seed: 77 });
    const terrorSim = new GameSimulation({
      vocationId: 'knight',
      floorNumber: 1,
      startingLevel: 18,
      terrorized: true,
      seed: 77,
    });
    const mNorm = normalSim.spawnMonster('skeleton', normalSim.player.x + 80, normalSim.player.y);
    const mTerror = terrorSim.spawnMonster('skeleton', terrorSim.player.x + 80, terrorSim.player.y);
    expect(mTerror.maxHp).toBeGreaterThan(mNorm.maxHp * 1.15);
  });

  it('implements all 5 Lethal Cursed Seals with zero hidden player buffs', () => {
    expect(ABYSSAL_SEAL_LIST).toHaveLength(5);
    expect(MAX_ACTIVE_SEALS).toBe(5);

    const allMods = computeSealModifiers([
      'seal_hunter',
      'seal_backspawn',
      'seal_siphoned_blood',
      'seal_enraged_sovereign',
      'seal_closing_dark',
    ]);
    expect(allMods.leadAimFloor).toBeCloseTo(0.8, 2);
    expect(allMods.backspawnInterval).toBe(25);
    expect(allMods.healAndBarrierMult).toBeCloseTo(0.55, 2);
    expect(allMods.blockRegularPotDrops).toBe(true);
    expect(allMods.bossHpMult).toBeCloseTo(1.4, 2);
    expect(allMods.bossPhase2Threshold).toBeCloseTo(0.65, 2);
    expect(allMods.bossEliteGuard).toBe(true);
    expect(allMods.waygateDuration).toBe(9);
    expect(allMods.darknessBonus).toBeGreaterThanOrEqual(0.24);
    expect(allMods.goldMult).toBeGreaterThan(3.0);

    // Seal of Siphoned Blood slashes Arcane Barrier cap by 45%
    const normalSorc = new GameSimulation({ vocationId: 'sorcerer', startingLevel: 15, seed: 12 });
    const cursedSorc = new GameSimulation({
      vocationId: 'sorcerer',
      startingLevel: 15,
      activeSeals: ['seal_siphoned_blood'],
      seed: 12,
    });
    expect(computePlayerStats(cursedSorc.player).arcaneBarrierCap).toBeLessThan(
      computePlayerStats(normalSorc.player).arcaneBarrierCap * 0.65,
    );
  });

  it('runs the 35s Double-or-Nothing Extraction Greed Altar and pays 2x Gold + Key + Guaranteed Class Unique on survival', () => {
    const sim = new GameSimulation({ vocationId: 'paladin', floorNumber: 2, startingLevel: 15, seed: 91 });
    sim.player.gold = 1200;
    const boss = sim.spawnMonster(sim.floor.bossId, sim.player.x + 80, sim.player.y);
    boss.isBoss = true;
    sim.bossSpawned = true;
    applyDamageToMonster(sim, boss, boss.maxHp * 10, 'holy', 0, 0, false);
    while (sim.phase === 'level_up' && sim.pendingUpgradeChoices.length > 0) {
      sim.applyUpgradeChoice(sim.pendingUpgradeChoices[0]!.id);
    }

    sim.openShrine();
    expect(sim.phase).toBe('shrine');
    const keysBefore = sim.abyssalKeysEarned;
    expect(sim.igniteGreedAltar()).toBe(true);
    expect(sim.phase).toBe('playing');
    expect(sim.greedAltar.active).toBe(true);

    // Keep player healthy at the exact center of the shrinking ring for 35s
    const idleInput = {
      moveX: 0,
      moveY: 0,
      aimWorldX: sim.player.x + 60,
      aimWorldY: sim.player.y,
      aimManual: false,
      actions: [] as string[],
      tapLockWorld: null,
      cycleTarget: false,
    };
    for (let i = 0; i < 36 * 60; i++) {
      sim.player.hp = sim.player.maxHp;
      sim.player.x = sim.greedAltar.centerX;
      sim.player.y = sim.greedAltar.centerY;
      sim.monsters.length = 0;
      sim.step(idleInput, 1 / 60);
      if (sim.greedAltar.completed) break;
    }

    expect(sim.greedAltar.completed).toBe(true);
    expect(sim.greedAltar.active).toBe(false);
    expect(sim.player.gold).toBeGreaterThanOrEqual(2400);
    expect(sim.abyssalKeysEarned).toBe(keysBefore + 1);
    const hasClassUnique =
      sim.lootDrops.some((d) => getItemDef(d.itemId)?.isClassUnique) ||
      sim.player.backpack.some((s) => getItemDef(s.itemId)?.isClassUnique) ||
      Object.values(sim.player.equipment).some((id) => Boolean(id && getItemDef(id)?.isClassUnique));
    expect(hasClassUnique).toBe(true);
  });

  it('runs The Demon Crucible (6x6 killbox, 4 Demon Lords -> 3 Class Unique choices) and The Cinder Labyrinth (4 Blood Seals -> Uber Overlord)', () => {
    // 1. Demon Crucible
    const crucibleDef = buildPinnacleFloorDef('demon_crucible');
    expect(crucibleDef.id).toBe('pinnacle_demon_crucible');
    const crucSim = new GameSimulation({
      vocationId: 'druid',
      startingLevel: 20,
      pinnacleMode: 'demon_crucible',
      seed: 666,
    });
    expect(crucSim.monsters.filter((m) => m.isBoss)).toHaveLength(4);
    for (const lord of [...crucSim.monsters]) {
      applyDamageToMonster(crucSim, lord, lord.maxHp * 10, 'ice', 0, 0, false);
    }
    expect(crucSim.phase).toBe('pinnacle_reward');
    expect(crucSim.pinnacleCleared).toBe('demon_crucible');
    expect(crucSim.pinnacleRewardChoices).toHaveLength(3);
    for (const id of crucSim.pinnacleRewardChoices) {
      const def = getItemDef(id);
      expect(def?.isClassUnique).toBe(true);
      expect(def?.vocationReq).toContain('druid');
    }
    const chosenId = crucSim.pinnacleRewardChoices[0]!;
    expect(crucSim.claimPinnacleUnique(chosenId)).toBe(true);
    expect(crucSim.phase).toBe('extracted');
    expect(crucSim.player.backpack.some((s) => s.itemId === chosenId)).toBe(true);

    // 2. Cinder Labyrinth
    const labSim = new GameSimulation({
      vocationId: 'knight',
      startingLevel: 20,
      pinnacleMode: 'cinder_labyrinth',
      seed: 777,
    });
    const seals = labSim.props.filter((p) => p.kind === 'blood_seal');
    expect(seals).toHaveLength(4);
    for (const s of seals) {
      labSim.player.x = s.x;
      labSim.player.y = s.y;
      tryInteractNearestProp(labSim);
    }
    expect(labSim.labyrinthSealsLit).toBe(4);
    expect(labSim.bossSpawned).toBe(true);
    const uber = labSim.monsters.find((m) => m.isBoss && m.defId === 'abyssal_overlord');
    expect(uber).toBeDefined();
    applyDamageToMonster(labSim, uber!, uber!.maxHp * 10, 'physical', 0, 0, false);
    expect(labSim.bossDefeated).toBe(true);
    expect(labSim.pinnacleCleared).toBe('cinder_labyrinth');
    expect(labSim.bossEmbersEarned).toBeGreaterThanOrEqual(3);
  });

  it('persists Endless Depth unlocks, Abyssal Seal Keys, and Pinnacle Clear records in DepotState', () => {
    let depot = createDefaultDepot();
    depot.unlockedMaxFloor = 4;
    depot.abyssalKeys = 0;

    // Extract after clearing Floor -4 Overlord -> unlocks Depth -5 and banks Abyssal Key!
    const sim = new GameSimulation({ vocationId: 'sorcerer', floorNumber: 4, startingLevel: 20, seed: 444 });
    sim.bossDefeated = true;
    depot = bankRunLootToDepot(
      depot,
      500,
      {},
      [],
      sim.getSummary(),
      true,
      { abyssalKeysEarned: 2, pinnacleCleared: 'demon_crucible' },
    );
    expect(depot.unlockedMaxFloor).toBe(5);
    expect(depot.deepestAbyssDepth).toBe(4);
    expect(depot.abyssalKeys).toBe(2);
    expect(depot.pinnacleClears.demon_crucible).toBe(1);

    const afterSpend = spendAbyssalKeys(depot, PINNACLE_PORTALS.demon_crucible.keyCost);
    expect(afterSpend.ok).toBe(true);
    expect(afterSpend.nextDepot.abyssalKeys).toBe(1);
    const failedSpend = spendAbyssalKeys(afterSpend.nextDepot, PINNACLE_PORTALS.cinder_labyrinth.keyCost);
    expect(failedSpend.ok).toBe(false);
  });
});

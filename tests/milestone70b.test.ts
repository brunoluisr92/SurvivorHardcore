import { describe, expect, it } from 'vitest';
import {
  ATLAS_BRANCHES,
  ATLAS_NODE_LIST,
  ATLAS_RESPEC_GOLD_COST,
  computeAtlasModifiers,
  getAtlasBranchNodes,
  MAX_ATLAS_POINTS,
  sanitizeAtlasNodes,
} from '../src/data/atlas';
import { getItemDef } from '../src/data/items';
import { applyDamageToMonster, hasEliteAffix } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { activateProp } from '../src/sim/props';
import type { InputFrame } from '../src/sim/types';
import {
  allocateAtlasNode,
  computeEarnedAtlasPoints,
  createDefaultDepot,
  respecAtlasTree,
} from '../src/storage/persistence';

const IDLE_INPUT: InputFrame = {
  moveX: 0,
  moveY: 0,
  aimWorldX: 0,
  aimWorldY: 0,
  actions: [],
};

describe('Milestone 7.0B — Abyssal Atlas Tree, Treasure Goblin, Breach Tears & Multi-Affix Elites', () => {
  it('defines 18 sequential Atlas nodes across 3 branches with retrospective points, prerequisites & 500gp respec', () => {
    expect(ATLAS_BRANCHES).toHaveLength(3);
    expect(ATLAS_NODE_LIST).toHaveLength(18);
    for (const b of ATLAS_BRANCHES) {
      const nodes = getAtlasBranchNodes(b.id);
      expect(nodes).toHaveLength(6);
      expect(nodes[5]!.isKeystone).toBe(true);
    }

    // Retrospective points: Floor -1..-4 cleared (unlockedMaxFloor = 5) -> 4 points; +2 pinnacles -> 6 points
    let depot = createDefaultDepot();
    depot.gold = 1200;
    depot.unlockedMaxFloor = 5;
    expect(computeEarnedAtlasPoints(depot)).toBe(4);
    depot.pinnacleClears = { demon_crucible: 1, cinder_labyrinth: 1 };
    expect(computeEarnedAtlasPoints(depot)).toBe(6);

    // Cap at MAX_ATLAS_POINTS (18)
    const maxDepot = { ...depot, unlockedMaxFloor: 20, deepestAbyssDepth: 20 };
    expect(computeEarnedAtlasPoints(maxDepot)).toBe(MAX_ATLAS_POINTS);

    // Prerequisite check: cannot allocate tier 2 before tier 1
    const badAlloc = allocateAtlasNode(depot, 'gilded_trails');
    expect(badAlloc.ok).toBe(false);

    // Sequential allocation works
    const r1 = allocateAtlasNode(depot, 'pack_bloodlust');
    expect(r1.ok).toBe(true);
    const r2 = allocateAtlasNode(r1.nextDepot, 'gilded_trails');
    expect(r2.ok).toBe(true);
    expect(r2.nextDepot.atlasNodes).toEqual(['pack_bloodlust', 'gilded_trails']);

    // Sanitizer strips orphaned nodes missing prerequisites
    expect(sanitizeAtlasNodes(['gilded_trails', 'vault_rumors'])).toEqual(['vault_rumors']);

    // Respec costs 500 gp & refunds all nodes
    const respec = respecAtlasTree(r2.nextDepot);
    expect(respec.ok).toBe(true);
    expect(respec.nextDepot.atlasNodes).toEqual([]);
    expect(respec.nextDepot.gold).toBe(1200 - ATLAS_RESPEC_GOLD_COST);
  });

  it('disables Abyssal Atlas modifiers inside Daily Sunken Gauntlet runs for pure mirror parity', () => {
    const hunterAll = getAtlasBranchNodes('hunter').map((n) => n.id);
    const normalSim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 7001,
      floorNumber: 1,
      atlasNodes: hunterAll,
    });
    expect(normalSim.atlasNodes).toHaveLength(6);
    expect(normalSim.atlasMods.apexPredator).toBe(true);
    expect(normalSim.atlasMods.goblinSpawnMult).toBe(2.0);

    const gauntletSim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 7001,
      floorNumber: 1,
      atlasNodes: hunterAll,
      gauntletMeta: {
        dateKey: '2026-12-24',
        seedCode: 'SG-TEST',
        title: 'Daily Test',
        isOfficial: true,
        startingFloor: 1,
      },
    });
    expect(gauntletSim.atlasNodes).toEqual([]);
    expect(gauntletSim.atlasMods.apexPredator).toBe(false);
    expect(gauntletSim.atlasMods.eliteRateMult).toBe(1.0);
  });

  it('spawns Covetous Treasure Goblin that flees, drops gold trails, escapes on timeout, and explodes into a Loot Piñata on kill', () => {
    const hunterAll = getAtlasBranchNodes('hunter').map((n) => n.id);
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 7002,
      floorNumber: 4,
      startingLevel: 16,
      atlasNodes: hunterAll,
    });

    const gob = sim.spawnTreasureGoblin(sim.player.x + 120, sim.player.y);
    expect(gob.isTreasureGoblin).toBe(true);
    expect(gob.goblinAlerted).toBe(false);

    // Step 1 second -> Goblin spots hero (<255px), alerts & sprints away
    const startDist = Math.hypot(gob.x - sim.player.x, gob.y - sim.player.y);
    for (let i = 0; i < 60; i++) {
      sim.step(IDLE_INPUT, FIXED_DT);
    }
    expect(gob.goblinAlerted).toBe(true);
    const afterDist = Math.hypot(gob.x - sim.player.x, gob.y - sim.player.y);
    expect(afterDist).toBeGreaterThanOrEqual(startDist - 5);

    // Slay Goblin -> Loot Piñata with gold burst, 2 high-iLvl rolled relics (1 guaranteed Class Unique via Apex Predator) & guaranteed Chaos Orb!
    sim.lootDrops = [];
    applyDamageToMonster(sim, gob, 99999, 'physical', 0, 0);
    expect(gob.hp).toBeLessThanOrEqual(0);
    expect(sim.orbsEarned.chaos_orb).toBeGreaterThanOrEqual(1);
    const rolledGearDrops = sim.lootDrops.filter((d) => !d.isGold && Boolean(d.gearInstance));
    expect(rolledGearDrops.length).toBeGreaterThanOrEqual(2);
    expect(rolledGearDrops.some((d) => Boolean(getItemDef(d.itemId)?.uniqueEffectId))).toBe(true);

    // Verify escape portal timeout when Goblin isn't killed
    const simEsc = new GameSimulation({ vocationId: 'knight', seed: 7003, floorNumber: 1 });
    const gob2 = simEsc.spawnTreasureGoblin(simEsc.player.x + 80, simEsc.player.y);
    gob2.goblinAlerted = true;
    gob2.goblinEscapeTimer = 0.05;
    for (let i = 0; i < 6; i++) simEsc.step(IDLE_INPUT, FIXED_DT);
    expect(simEsc.monsters.some((m) => m.id === gob2.id)).toBe(false);
  });

  it('spawns extra Strongboxes & guaranteed Breach Tear with Greedlord Atlas, expanding ring & paying Tier IV Breach Coffer', () => {
    const greedAll = getAtlasBranchNodes('greedlord').map((n) => n.id);
    const sim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 7004,
      floorNumber: 3,
      startingLevel: 14,
      atlasNodes: greedAll,
    });

    // Vault Rumors (+1 Strongbox -> 3 total) + Widening Tears (100% Breach Tear)
    const chests = sim.props.filter((p) => p.kind === 'cursed_chest');
    const breachProp = sim.props.find((p) => p.kind === 'breach_tear');
    expect(chests.length).toBe(3);
    expect(breachProp).toBeDefined();

    // Ignite Breach Tear -> 24s duration (20 + 4s Lingering Rifts) & expanding violet ring
    const ok = activateProp(sim, breachProp!);
    expect(ok).toBe(true);
    expect(sim.breachEvent.active).toBe(true);
    expect(sim.breachEvent.duration).toBe(24);
    expect(sim.monsters.some((m) => m.isBreachMob)).toBe(true);

    // Escalate to Tier IV via Breach kills & collapse Breach -> Boss Ember + Orbs + Rolled Relics!
    sim.breachEvent.kills = 22;
    sim.breachEvent.tier = 4;
    sim.breachEvent.remaining = 0.02;
    sim.lootDrops = [];
    sim.step(IDLE_INPUT, FIXED_DT);
    sim.step(IDLE_INPUT, FIXED_DT);
    expect(sim.breachEvent.active).toBe(false);
    expect(sim.breachEvent.completed).toBe(true);
    expect(sim.bossEmbersEarned).toBeGreaterThanOrEqual(1);
    expect(sim.orbsEarned.chaos_orb).toBeGreaterThanOrEqual(1);
    expect(sim.orbsEarned.exalt_orb).toBeGreaterThanOrEqual(1);
    expect(sim.lootDrops.filter((d) => !d.isGold && Boolean(d.gearInstance)).length).toBeGreaterThanOrEqual(2);
  });

  it('stacks 2 Elite affixes on Depth -5, 3 affixes on Depth -8+, applies 85% Shielding DR & Teleporter blink', () => {
    const sim5 = new GameSimulation({ vocationId: 'paladin', seed: 7005, floorNumber: 5, startingLevel: 18 });
    const e5 = sim5.spawnEliteMonster('hellhound', sim5.player.x + 140, sim5.player.y, 'teleporter');
    expect(e5.eliteAffixes?.length).toBe(2);
    expect(hasEliteAffix(e5, 'teleporter')).toBe(true);

    // Trigger Teleporter blink behind player
    const oldX = e5.x;
    e5.teleportTimer = 0.01;
    sim5.step(IDLE_INPUT, FIXED_DT);
    expect(Math.hypot(e5.x - oldX, e5.y - sim5.player.y)).toBeGreaterThan(10);

    // Depth -8 rolls 3 distinct stacked affixes!
    const sim8 = new GameSimulation({ vocationId: 'paladin', seed: 7006, floorNumber: 8, startingLevel: 20 });
    const e8 = sim8.spawnEliteMonster('hellhound', sim8.player.x + 150, sim8.player.y, 'shielding');
    expect(e8.eliteAffixes?.length).toBe(3);
    expect(new Set(e8.eliteAffixes).size).toBe(3);

    // Verify Shielding 85% DR dome
    e8.shieldingActiveTimer = 0;
    const unshieldedDmg = applyDamageToMonster(sim8, e8, 200, 'physical', 0, 0);
    e8.shieldingActiveTimer = 1.5;
    const shieldedDmg = applyDamageToMonster(sim8, e8, 200, 'physical', 0, 0);
    expect(shieldedDmg).toBeLessThan(unshieldedDmg * 0.3);
  });

  it('triggers Sovereign Twin Throne on Endless Depth -5+ requiring both bosses slain for 2x Keys & 2x Embers', () => {
    const sovAll = getAtlasBranchNodes('sovereign').map((n) => n.id);
    expect(computeAtlasModifiers(sovAll).twinThroneChance).toBe(0.2);

    // Find a seed where Twin Throne procs (20% chance -> hits within a few tries)
    let twinSim: GameSimulation | null = null;
    for (let s = 1; s <= 40; s++) {
      const candidate = new GameSimulation({
        vocationId: 'sorcerer',
        seed: 7100 + s,
        floorNumber: 5,
        startingLevel: 20,
        atlasNodes: sovAll,
      });
      candidate.summonBossEarly();
      if (candidate.twinBossActive) {
        twinSim = candidate;
        break;
      }
    }
    expect(twinSim).not.toBeNull();
    const bosses = twinSim!.monsters.filter((m) => m.isBoss);
    expect(bosses).toHaveLength(2);

    // Slaying 1st twin does NOT clear the floor yet!
    applyDamageToMonster(twinSim!, bosses[0]!, 999999, 'ice', 0, 0);
    expect(twinSim!.bossDefeated).toBe(false);

    // Slaying 2nd twin clears the floor & awards 2x Keys (2) + doubled Boss Embers!
    applyDamageToMonster(twinSim!, bosses[1]!, 999999, 'ice', 0, 0);
    expect(twinSim!.bossDefeated).toBe(true);
    expect(twinSim!.abyssalKeysEarned).toBe(2);
    expect(twinSim!.bossEmbersEarned).toBeGreaterThanOrEqual(4);
  });
});

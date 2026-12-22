import { describe, expect, it } from 'vitest';
import { computePlayerStats, hasStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { activateProp, tryBreakBarrelsInArea, tryInteractPropAtWorld } from '../src/sim/props';

describe('Milestone 3.2 — Interactive Dungeon Props, Cursed Strongboxes & Boss Dual-Pose', () => {
  it('spawns Barrels, Cursed Strongboxes, and 1-time Buff Shrines on every floor', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 501 });
    const barrels = sim.props.filter((p) => p.kind === 'barrel');
    const chests = sim.props.filter((p) => p.kind === 'cursed_chest');
    const shrines = sim.props.filter(
      (p) => p.kind === 'shrine_heal' || p.kind === 'shrine_mana' || p.kind === 'shrine_fury',
    );
    expect(barrels.length).toBeGreaterThanOrEqual(6);
    expect(chests.length).toBe(2);
    expect(shrines.length).toBe(2);
  });

  it('smashes Barrels via combat area without stealing enemy Target-Lock and drops supplies', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 502 });
    const skeleton = sim.spawnMonster('skeleton', sim.player.x + 80, sim.player.y);
    sim.player.lockedTargetId = skeleton.id;

    const barrel = sim.props.find((p) => p.kind === 'barrel')!;
    const dropsBefore = sim.lootDrops.length;
    const broken = tryBreakBarrelsInArea(sim, barrel.x, barrel.y, 28);

    expect(broken).toBe(1);
    expect(barrel.state).toBe('destroyed');
    expect(sim.lootDrops.length).toBeGreaterThan(dropsBefore);
    // Barrel destruction must NEVER steal Target-Lock from the selected enemy!
    expect(sim.player.lockedTargetId).toBe(skeleton.id);
  });

  it('activates 1-time Dungeon Buff Shrines cleanly via click/[T] and prevents double use', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 503 });
    const shrine = sim.props.find((p) => p.kind.startsWith('shrine_'))!;
    shrine.kind = 'shrine_fury';
    sim.player.x = shrine.x - 24;
    sim.player.y = shrine.y;

    const ok = tryInteractPropAtWorld(sim, shrine.x, shrine.y);
    expect(ok).toBe(true);
    expect(shrine.state).toBe('used');
    expect(hasStatus(sim.player.statuses, 'shrine_fury')).toBe(true);
    expect(computePlayerStats(sim.player).critChance).toBeGreaterThanOrEqual(0.2);

    // Second interaction does nothing
    expect(activateProp(sim, shrine)).toBe(false);
  });

  it('locks Cursed Strongbox treasure until all ambush guardians are slain, then bursts out Relic + Gold + Runes', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 504 });
    const chest = sim.props.find((p) => p.kind === 'cursed_chest')!;
    sim.player.x = chest.x - 26;
    sim.player.y = chest.y;

    // Trigger via [T] key (interactProp: true)
    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x,
        aimWorldY: sim.player.y,
        actions: [],
        interactProp: true,
      },
      FIXED_DT,
    );

    expect(chest.state).toBe('active_ambush');
    const guardians = sim.monsters.filter((m) => m.cursedChestId === chest.id);
    expect(guardians.length).toBeGreaterThanOrEqual(3);
    expect(chest.guardiansRemaining).toBe(guardians.length);

    // Kill all guardians except last -> chest must STILL be locked
    for (let i = 0; i < guardians.length - 1; i++) {
      guardians[i]!.hp = 0;
      sim.handleMonsterKilled(guardians[i]!);
    }
    expect(chest.state).toBe('active_ambush');

    // Kill final guardian -> Strongbox unlocks & drops guaranteed Relic + Gold + Runes!
    const dropsBeforeUnlock = sim.lootDrops.length;
    const last = guardians[guardians.length - 1]!;
    last.hp = 0;
    sim.handleMonsterKilled(last);

    expect(chest.state).toBe('used');
    expect(chest.guardiansRemaining).toBe(0);
    expect(sim.lootDrops.length).toBeGreaterThanOrEqual(dropsBeforeUnlock + 3);
    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'cursed_chest_unlocked')).toBe(true);
  });
});

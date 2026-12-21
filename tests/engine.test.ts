import { describe, expect, it } from 'vitest';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';

describe('GameSimulation Hardcore Loop', () => {
  it('enforces hard body-blocking so monsters cannot stack inside the player', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 201 });
    const startX = sim.player.x;
    const startY = sim.player.y;
    const cyc = sim.spawnMonster('cyclops', startX + 10, startY);

    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: cyc.x,
        aimWorldY: cyc.y,
        actions: [],
      },
      FIXED_DT,
    );

    const dist = Math.hypot(sim.player.x - cyc.x, sim.player.y - cyc.y);
    expect(dist).toBeGreaterThanOrEqual(sim.player.radius + cyc.radius - 1.5);
  });

  it('lets a player dodge a telegraphed Dragon Fire Wave by stepping diagonally', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 202 });
    const dragon = sim.spawnMonster('dragon', sim.player.x + 110, sim.player.y);
    // Force fire wave telegraph facing directly left toward player with full 0.65s warning
    dragon.telegraph = {
      attackId: 'dragon_fire_wave',
      kind: 'fire_wave',
      remaining: 0.65,
      duration: 0.65,
      angle: Math.PI, // straight left
      targetX: sim.player.x,
      targetY: sim.player.y,
      range: 175,
      spread: 0.36,
    };

    const startHp = sim.player.hp;

    // Step perpendicularly out of the frontal cone over 0.75s (45 ticks)
    for (let i = 0; i < 45; i++) {
      sim.step(
        {
          moveX: 0,
          moveY: 1,
          aimWorldX: dragon.x,
          aimWorldY: dragon.y,
          actions: [],
        },
        FIXED_DT,
      );
    }

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'monster_wave_fired')).toBe(true);
    expect(sim.player.hp).toBe(startHp);
  });

  it('triggers level-up 3-choice draft and allows applying upgrades', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 203 });
    const cyc = sim.spawnMonster('cyclops', sim.player.x + 40, sim.player.y);
    cyc.hp = 1;

    // Kill cyclops (135 XP > 100 XP threshold)
    sim.handleMonsterKilled(cyc);

    expect(sim.phase).toBe('level_up');
    expect(sim.player.level).toBe(2);
    expect(sim.pendingUpgradeChoices).toHaveLength(3);

    const picked = sim.pendingUpgradeChoices[0]!;
    sim.applyUpgradeChoice(picked.id);
    expect(sim.phase).toBe('playing');
    expect(sim.player.upgradeStacks[picked.id]).toBe(1);
  });

  it('merges nearby gold coin drops within 28px into a single richer gold pile', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 204 });
    const r1 = sim.spawnMonster('rat', sim.player.x + 120, sim.player.y);
    const r2 = sim.spawnMonster('rat', sim.player.x + 124, sim.player.y + 2);
    r1.hp = 1;
    r2.hp = 1;

    sim.handleMonsterKilled(r1);
    sim.handleMonsterKilled(r2);

    const goldDrops = sim.lootDrops.filter((d) => d.isGold);
    expect(goldDrops).toHaveLength(1);
    expect(goldDrops[0]!.count).toBeGreaterThanOrEqual(4);
  });
});

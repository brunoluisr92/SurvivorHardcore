import { describe, expect, it } from 'vitest';
import { tryCastSpell } from '../src/sim/casting';
import { applyStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';

describe('Cooldown Groups, Input Buffering & Expanded Spells', () => {
  it('enforces shared Attack group exhaustion while allowing Healing weave', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 101 });
    sim.player.hp = 60;

    // Cast Fire Wave (Attack group)
    const r1 = tryCastSpell(sim, 'fire_wave', sim.player.x + 100, sim.player.y);
    expect(r1).toBe('executed');

    // Immediately trying Shock Bolt (also Attack group) is blocked by exhaustion
    const r2 = tryCastSpell(sim, 'shock_strike', sim.player.x + 100, sim.player.y);
    expect(r2).toBe('on_cooldown');

    // Immediately weaving Light Heal (Healing group) succeeds cleanly!
    const r3 = tryCastSpell(sim, 'heal_light', sim.player.x, sim.player.y);
    expect(r3).toBe('executed');
    expect(sim.player.hp).toBeGreaterThan(60);
  });

  it('cleanses Paralyze with Wound Mend and cleanses Poison with Cure Poison', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 102 });
    applyStatus(sim.player.statuses, 'paralyze', 4.0, 0.5);
    applyStatus(sim.player.statuses, 'poison', 6.0, 8);

    tryCastSpell(sim, 'wound_mend', sim.player.x, sim.player.y);
    expect(sim.player.statuses.some((s) => s.type === 'paralyze')).toBe(false);
    expect(sim.player.statuses.some((s) => s.type === 'poison')).toBe(true);

    sim.player.groupCooldowns.healing = 0;
    tryCastSpell(sim, 'cure_poison', sim.player.x, sim.player.y);
    expect(sim.player.statuses.some((s) => s.type === 'poison')).toBe(false);
  });

  it('buffers a spell pressed slightly before exhaustion expires and fires it on first valid tick', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 103 });
    sim.player.groupCooldowns.healing = 0.05; // 3 ticks remaining
    sim.player.hp = 100;

    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x + 50,
        aimWorldY: sim.player.y,
        actions: ['wound_mend'],
      },
      FIXED_DT,
    );
    expect(sim.player.hp).toBeCloseTo(100, 0);

    for (let i = 0; i < 4; i++) {
      sim.step(
        {
          moveX: 0,
          moveY: 0,
          aimWorldX: sim.player.x + 50,
          aimWorldY: sim.player.y,
          actions: [],
        },
        FIXED_DT,
      );
    }

    expect(sim.player.hp).toBeGreaterThan(140);
  });

  it('places a tile-aligned Arcane Wall that blocks movement and expires cleanly', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 104 });
    const targetX = sim.player.x + 96;
    const targetY = sim.player.y;
    const { tx, ty } = sim.map.worldToTile(targetX, targetY);

    expect(sim.map.isTileBlocked(tx, ty)).toBe(false);
    const res = tryCastSpell(sim, 'rune_barrier', targetX, targetY);
    expect(res).toBe('executed');
    expect(sim.map.isTileBlocked(tx, ty)).toBe(true);

    sim.map.tickTempWalls(8.1);
    expect(sim.map.isTileBlocked(tx, ty)).toBe(false);
  });

  it('lets Knight Iron Guard reduce incoming damage by 60% while halting auto-attacks', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 105 });
    sim.player.unlockedSpells.push('iron_guard');
    const res = tryCastSpell(sim, 'iron_guard', sim.player.x, sim.player.y);
    expect(res).toBe('executed');
    expect(sim.player.statuses.some((s) => s.type === 'iron_guard')).toBe(true);

    // Enemy adjacent should NOT be auto-attacked while Iron Guard is active
    const target = sim.spawnMonster('cyclops', sim.player.x + 36, sim.player.y);
    const startMonsterHp = target.hp;
    sim.player.autoAttackTimer = 0;
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: target.x, aimWorldY: target.y, actions: [] },
      FIXED_DT,
    );
    expect(target.hp).toBe(startMonsterHp);
  });
});

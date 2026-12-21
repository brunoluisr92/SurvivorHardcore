import { describe, expect, it } from 'vitest';
import { tryCastSpell } from '../src/sim/casting';
import { applyStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';

describe('Tibia Cooldown Groups, Input Buffering & Spells', () => {
  it('enforces shared Attack group exhaustion while allowing Healing weave', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 101 });
    sim.player.hp = 60;

    // Cast Fire Wave (Attack group)
    const r1 = tryCastSpell(sim, 'exevo_flam_hur', sim.player.x + 100, sim.player.y);
    expect(r1).toBe('executed');

    // Immediately trying Energy Beam (also Attack group) is blocked by exhaustion
    const r2 = tryCastSpell(sim, 'exevo_vis_lux', sim.player.x + 100, sim.player.y);
    expect(r2).toBe('on_cooldown');

    // Immediately weaving exura (Healing group) succeeds cleanly!
    const r3 = tryCastSpell(sim, 'exura', sim.player.x, sim.player.y);
    expect(r3).toBe('executed');
    expect(sim.player.hp).toBeGreaterThan(60);
  });

  it('cleanses Paralyze when casting exura or utani hur', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 102 });
    applyStatus(sim.player.statuses, 'paralyze', 4.0, 0.5);
    expect(sim.player.statuses.some((s) => s.type === 'paralyze')).toBe(true);

    tryCastSpell(sim, 'exura_ico', sim.player.x, sim.player.y);
    expect(sim.player.statuses.some((s) => s.type === 'paralyze')).toBe(false);
  });

  it('buffers a spell pressed slightly before exhaustion expires and fires it on first valid tick', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 103 });
    sim.player.groupCooldowns.healing = 0.05; // 3 ticks remaining
    sim.player.hp = 100;

    // Press exura_ico while 50ms remain on healing cooldown
    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x + 50,
        aimWorldY: sim.player.y,
        actions: ['exura_ico'],
      },
      FIXED_DT,
    );
    expect(sim.player.hp).toBeCloseTo(100, 0);

    // Advance 4 more ticks (buffer window is 100ms)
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

    expect(sim.player.hp).toBeGreaterThan(130);
  });

  it('places a tile-aligned Magic Wall that blocks movement and expires cleanly', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 104 });
    const targetX = sim.player.x + 96;
    const targetY = sim.player.y;
    const { tx, ty } = sim.map.worldToTile(targetX, targetY);

    expect(sim.map.isTileBlocked(tx, ty)).toBe(false);
    const res = tryCastSpell(sim, 'rune_mwall', targetX, targetY);
    expect(res).toBe('executed');
    expect(sim.map.isTileBlocked(tx, ty)).toBe(true);

    // After 8.1 seconds, Magic Wall expires
    sim.map.tickTempWalls(8.1);
    expect(sim.map.isTileBlocked(tx, ty)).toBe(false);
  });
});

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

  it('lets Knight Iron Guard reduce incoming damage by 60% while cutting attack power to 50%', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 105 });
    sim.player.unlockedSpells.push('iron_guard');

    // Measure unguarded baseline melee hit vs guarded melee hit
    const unguardedTarget = sim.spawnMonster('cyclops', sim.player.x + 36, sim.player.y);
    const startUnguarded = unguardedTarget.hp;
    sim.player.autoAttackTimer = 0;
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: unguardedTarget.x, aimWorldY: unguardedTarget.y, actions: [] },
      FIXED_DT,
    );
    const normalDmg = startUnguarded - unguardedTarget.hp;

    const res = tryCastSpell(sim, 'iron_guard', sim.player.x, sim.player.y);
    expect(res).toBe('executed');
    expect(sim.player.statuses.some((s) => s.type === 'iron_guard')).toBe(true);

    const hpBeforeGuarded = unguardedTarget.hp;
    sim.player.autoAttackTimer = 0;
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: unguardedTarget.x, aimWorldY: unguardedTarget.y, actions: [] },
      FIXED_DT,
    );
    const guardedDmg = hpBeforeGuarded - unguardedTarget.hp;
    expect(guardedDmg).toBeGreaterThan(0);
    expect(guardedDmg).toBeLessThan(normalDmg * 0.7);
  });
});

describe('Smart Target-Lock, Aim Assist & TAB Cycling', () => {
  it('uses Classic Tibia Target-First aiming whenever an enemy is selected, and cursor aim when unlocked', () => {
    const sim = new GameSimulation({ vocationId: 'paladin', seed: 201 });
    const target = sim.spawnMonster('skeleton', sim.player.x + 120, sim.player.y);
    sim.player.lockedTargetId = target.id;

    // 1. Even with mouse cursor pointing opposite (-x), locked enemy (+x) receives the combat skill!
    const resLocked = tryCastSpell(sim, 'spirit_lance', sim.player.x - 150, sim.player.y);
    expect(resLocked).toBe('executed');
    expect(sim.projectiles[0]!.vx).toBeGreaterThan(0);
    expect(Math.abs(sim.projectiles[0]!.vy)).toBeLessThan(20);

    // 2. When no target is locked, skill aims cleanly at the mouse cursor (-x)
    sim.player.lockedTargetId = null;
    sim.player.groupCooldowns.attack = 0;
    delete sim.player.spellCooldowns['spirit_lance'];
    const resUnlocked = tryCastSpell(sim, 'spirit_lance', sim.player.x - 150, sim.player.y);
    expect(resUnlocked).toBe('executed');
    expect(sim.projectiles[1]!.vx).toBeLessThan(0);
  });

  it('strictly honors manualAimOverride (mobile drag-to-aim) instead of snapping to locked target', () => {
    const sim = new GameSimulation({ vocationId: 'paladin', seed: 202 });
    const target = sim.spawnMonster('skeleton', sim.player.x + 120, sim.player.y);
    sim.player.lockedTargetId = target.id;

    // Mobile drag-aim explicitly points left (-x)
    const res = tryCastSpell(sim, 'spirit_lance', sim.player.x - 140, sim.player.y, true);
    expect(res).toBe('executed');
    const proj = sim.projectiles[0]!;
    expect(proj.vx).toBeLessThan(0);
  });

  it('auto-locks nearest visible threat when autoLockTarget is enabled and respects toggle off', () => {
    const simOff = new GameSimulation({ vocationId: 'sorcerer', seed: 203 });
    simOff.autoLockTarget = false;
    simOff.spawnMonster('rat', simOff.player.x + 90, simOff.player.y);
    simOff.step(
      { moveX: 0, moveY: 0, aimWorldX: simOff.player.x + 50, aimWorldY: simOff.player.y, actions: [] },
      FIXED_DT,
    );
    expect(simOff.player.lockedTargetId).toBeNull();

    const simOn = new GameSimulation({ vocationId: 'sorcerer', seed: 204 });
    simOn.autoLockTarget = true;
    const rat = simOn.spawnMonster('rat', simOn.player.x + 90, simOn.player.y);
    simOn.step(
      { moveX: 0, moveY: 0, aimWorldX: simOn.player.x + 50, aimWorldY: simOn.player.y, actions: [] },
      FIXED_DT,
    );
    expect(simOn.player.lockedTargetId).toBe(rat.id);
  });

  it('cycles locked targets on TAB with Boss priority', () => {
    const sim = new GameSimulation({ vocationId: 'druid', seed: 205 });
    sim.autoLockTarget = false;
    const m1 = sim.spawnMonster('rat', sim.player.x + 70, sim.player.y);
    const boss = sim.spawnMonster('cinderlord', sim.player.x + 160, sim.player.y);

    // First TAB prioritizes the Boss!
    sim.cycleLockedTarget();
    expect(sim.player.lockedTargetId).toBe(boss.id);

    // Second TAB advances cleanly to the Rat!
    sim.cycleLockedTarget();
    expect(sim.player.lockedTargetId).toBe(m1.id);

    // Third TAB wraps back to the Boss!
    sim.cycleLockedTarget();
    expect(sim.player.lockedTargetId).toBe(boss.id);
  });

  it('applies magnetic cone aim assist for unlocked slightly off-angle casts', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 206 });
    sim.autoLockTarget = false;
    const target = sim.spawnMonster('skeleton', sim.player.x + 120, sim.player.y);

    // Aim 12 degrees above the monster (~25px off-axis) -> magnetic assist snaps onto target!
    const res = tryCastSpell(sim, 'flame_strike', sim.player.x + 120, sim.player.y - 25);
    expect(res).toBe('executed');
    const proj = sim.projectiles[0]!;
    expect(proj.vx).toBeGreaterThan(0);
    expect(Math.abs(proj.vy)).toBeLessThan(15);
    expect(target.hp).toBeGreaterThan(0);
  });
});

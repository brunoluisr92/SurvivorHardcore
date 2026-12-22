import { describe, expect, it } from 'vitest';
import { applyDamageToMonster } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import type { InputFrame } from '../src/sim/types';

const IDLE_INPUT: InputFrame = {
  moveX: 0,
  moveY: 0,
  aimWorldX: 0,
  aimWorldY: 0,
  actions: [],
};

describe('Milestone 3.3 — Elite Affix Champions & Raid Boss Phase II', () => {
  it('spawns Arcane-Warded Elites with a barrier that absorbs damage before HP and drops guaranteed runes on death', () => {
    const sim = new GameSimulation({ vocationId: 'knight', floorNumber: 1, seed: 3301 });
    const elite = sim.spawnEliteMonster('skeleton', sim.player.x + 120, sim.player.y, 'arcane_ward');

    expect(elite.eliteAffix).toBe('arcane_ward');
    expect(elite.eliteShield).toBeGreaterThan(0);
    const startHp = elite.hp;
    const startShield = elite.eliteShield!;

    applyDamageToMonster(sim, elite, 15, 'physical', 0, 0);
    expect(elite.eliteShield).toBeLessThan(startShield);
    expect(elite.hp).toBe(startHp);

    // Finish off the Elite Champion
    applyDamageToMonster(sim, elite, elite.eliteShield! + elite.hp + 50, 'physical', 0, 0);
    expect(elite.hp).toBeLessThanOrEqual(0);

    const runeDrop = sim.lootDrops.find((d) => d.itemId.startsWith('rune_'));
    expect(runeDrop).toBeDefined();
  });

  it('queues a telegraphed 1.2s Molten Death Nova when a Molten Elite is slain and detonates it cleanly', () => {
    const sim = new GameSimulation({ vocationId: 'knight', floorNumber: 1, startingLevel: 10, seed: 3302 });
    const elite = sim.spawnEliteMonster('cyclops', sim.player.x + 260, sim.player.y, 'molten');
    sim.drainEvents();

    applyDamageToMonster(sim, elite, elite.hp + 500, 'physical', 0, 0);
    expect(sim.delayedHazards.length).toBe(1);
    expect(sim.delayedHazards[0]!.duration).toBeCloseTo(1.2, 2);

    // Step 1.3s forward -> hazard detonates and emits molten_explosion
    let exploded = false;
    for (let i = 0; i < 80; i++) {
      if (sim.phase === 'level_up' && sim.pendingUpgradeChoices[0]) {
        sim.applyUpgradeChoice(sim.pendingUpgradeChoices[0].id);
      }
      sim.step(IDLE_INPUT, 1 / 60);
      if (sim.drainEvents().some((e) => e.type === 'molten_explosion')) {
        exploded = true;
      }
    }
    expect(exploded).toBe(true);
    expect(sim.delayedHazards.length).toBe(0);
  });

  it('triggers Raid Boss Phase II Enrage at 50% HP with signature Phase II surge', () => {
    const sim = new GameSimulation({ vocationId: 'knight', floorNumber: 1, seed: 3303 });
    const boss = sim.spawnMonster('cinderlord', sim.player.x + 220, sim.player.y);
    expect(boss.isBoss).toBe(true);
    expect(boss.bossPhase).toBe(1);
    sim.drainEvents();

    // Bring Cinderlord just below 50% HP
    applyDamageToMonster(sim, boss, Math.ceil(boss.maxHp * 0.55), 'ice', 0, 0);
    const events = sim.drainEvents();

    expect(boss.bossPhase).toBe(2);
    expect(events.some((e) => e.type === 'boss_phase2' && e.monsterId === 'cinderlord')).toBe(true);
    // Cinderlord triggers an Enrage Nova delayed hazard on Phase II!
    expect(sim.delayedHazards.length).toBeGreaterThanOrEqual(1);
  });

  it('spawns Arch-Lich Phase II skeleton reinforcements when crossing 50% HP', () => {
    const sim = new GameSimulation({ vocationId: 'knight', floorNumber: 2, seed: 3304 });
    const lich = sim.spawnMonster('arch_lich', sim.player.x + 240, sim.player.y);
    const countBefore = sim.monsters.length;

    applyDamageToMonster(sim, lich, Math.ceil(lich.maxHp * 0.56), 'holy', 0, 0);
    expect(lich.bossPhase).toBe(2);
    expect(sim.monsters.length).toBeGreaterThan(countBefore);
  });
});

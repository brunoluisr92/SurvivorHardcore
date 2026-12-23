import { describe, expect, it } from 'vitest';
import {
  applyDamageToMonster,
  applyDamageToPlayer,
  applyManaDrainToPlayer,
  applyStatus,
} from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';

describe('Tibia Hardcore Combat Rules', () => {
  it('enforces the 2-target shielding cap and triggers shield_broken on the 3rd melee attacker', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 12345 });
    sim.drainEvents();

    // Hits 1 & 2 are mitigated by shielding
    applyDamageToPlayer(sim, 25, 'physical', true, 'Cyclops');
    applyDamageToPlayer(sim, 25, 'physical', true, 'Cyclops');
    const eventsBefore3rd = sim.drainEvents();
    expect(eventsBefore3rd.some((e) => e.type === 'shield_broken')).toBe(false);

    // Hit 3 breaks shielding!
    applyDamageToPlayer(sim, 35, 'physical', true, 'Cyclops');
    const eventsOn3rd = sim.drainEvents();
    expect(eventsOn3rd.some((e) => e.type === 'shield_broken')).toBe(true);
  });

  it('absorbs damage with Mana during utamo vita and shatters when Mana runs dry', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 99 });
    applyStatus(sim.player.statuses, 'magic_shield', 14, 1);
    sim.player.mana = 50;
    const startHp = sim.player.hp;
    sim.drainEvents();

    // Deal lethal-sized fire damage exceeding remaining 50 mana
    applyDamageToPlayer(sim, 90, 'fire', false, 'Dragon Fire Wave');
    const events = sim.drainEvents();

    expect(sim.player.mana).toBe(0);
    expect(sim.player.hp).toBeLessThan(startHp);
    expect(events.some((e) => e.type === 'magic_shield_shattered')).toBe(true);
    expect(sim.player.statuses.some((s) => s.type === 'magic_shield')).toBe(false);
  });

  it('enforces crackable Dragon Fire resistance (78%) and Ice weakness (+25%)', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 7 });
    const dragon = sim.spawnMonster('dragon', sim.player.x + 80, sim.player.y);
    const initialHp = dragon.hp;
    sim.drainEvents();

    const fireDmg = applyDamageToMonster(sim, dragon, 100, 'fire', 0, 0);
    const fireEvents = sim.drainEvents();
    expect(fireDmg).toBe(22); // M5.0B: 78% crackable Fire resistance (no 100% hard-immunity bricks!)
    expect(dragon.hp).toBe(initialHp - 22);
    expect(fireEvents.some((e) => e.type === 'damage_dealt' && e.amount === 22)).toBe(true);

    const iceDmg = applyDamageToMonster(sim, dragon, 100, 'ice', 0, 0);
    expect(iceDmg).toBe(125); // Dragon takes +25% from Ice
    expect(dragon.hp).toBe(initialHp - 22 - 125);
  });

  it('consumes Amulet of Loss on lethal damage to protect gear', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 42,
      carriedEquipment: { amulet: 'amulet_of_loss', boots: 'boots_of_haste' },
    });
    sim.drainEvents();

    applyDamageToPlayer(sim, 9999, 'fire', false, 'Demodras');
    const events = sim.drainEvents();

    expect(sim.phase).toBe('dead');
    expect(sim.protectedByAoL).toBe(true);
    expect(sim.player.equipment.amulet).toBeUndefined();
    expect(sim.player.equipment.boots).toBe('boots_of_haste');
    expect(events.some((e) => e.type === 'player_died' && e.protectedByAoL)).toBe(true);
  });

  it('silences Sorcerer wand auto-attack when Mana runs dry and spends 3 MP per shot when available', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 77 });
    const target = sim.spawnMonster('cyclops', sim.player.x + 120, sim.player.y);
    sim.player.foodTimer = 0;
    sim.player.autoAttackTimer = 0;

    // With 0 mana, wand cannot fire
    sim.player.mana = 0;
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: target.x, aimWorldY: target.y, actions: [] },
      FIXED_DT,
    );
    expect(sim.projectiles).toHaveLength(0);

    // With 10 mana, wand fires and consumes 3 MP (Wand of Vortex)
    sim.player.mana = 10;
    sim.player.autoAttackTimer = 0;
    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: target.x, aimWorldY: target.y, actions: [] },
      FIXED_DT,
    );
    expect(sim.projectiles).toHaveLength(1);
    expect(sim.player.mana).toBe(7);
  });

  it('lets Knight basic sword attack cleave up to 2 frontal enemies', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 88 });
    const r1 = sim.spawnMonster('cyclops', sim.player.x + 36, sim.player.y - 6);
    const r2 = sim.spawnMonster('cyclops', sim.player.x + 36, sim.player.y + 8);
    const hp1 = r1.hp;
    const hp2 = r2.hp;
    sim.player.autoAttackTimer = 0;

    sim.step(
      { moveX: 0, moveY: 0, aimWorldX: r1.x, aimWorldY: r1.y, actions: [] },
      FIXED_DT,
    );

    expect(r1.hp).toBeLessThan(hp1);
    expect(r2.hp).toBeLessThan(hp2);
  });

  it('drains player Mana via Beholder Mana Drain and shatters utamo vita when emptied', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 91 });
    applyStatus(sim.player.statuses, 'magic_shield', 12, 1);
    sim.player.mana = 30;
    sim.drainEvents();

    const drained = applyManaDrainToPlayer(sim, 45, 'Beholder');
    const events = sim.drainEvents();

    expect(drained).toBe(30);
    expect(sim.player.mana).toBe(0);
    expect(sim.player.statuses.some((s) => s.type === 'magic_shield')).toBe(false);
    expect(events.some((e) => e.type === 'mana_drained')).toBe(true);
    expect(events.some((e) => e.type === 'magic_shield_shattered')).toBe(true);
  });
});

import { describe, expect, it } from 'vitest';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';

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

  it('strictly enforces Dragon Fire immunity and Ice weakness', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 7 });
    const dragon = sim.spawnMonster('dragon', sim.player.x + 80, sim.player.y);
    const initialHp = dragon.hp;
    sim.drainEvents();

    const fireDmg = applyDamageToMonster(sim, dragon, 100, 'fire', 0, 0);
    const fireEvents = sim.drainEvents();
    expect(fireDmg).toBe(0);
    expect(dragon.hp).toBe(initialHp);
    expect(fireEvents.some((e) => e.type === 'damage_dealt' && e.immune)).toBe(true);

    const iceDmg = applyDamageToMonster(sim, dragon, 100, 'ice', 0, 0);
    expect(iceDmg).toBe(125); // Dragon takes +25% from Ice
    expect(dragon.hp).toBe(initialHp - 125);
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
});

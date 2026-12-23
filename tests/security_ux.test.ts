import { describe, expect, it } from 'vitest';
import { tryCastSpell } from '../src/sim/casting';
import { GameSimulation } from '../src/sim/engine';
import { loadDepot } from '../src/storage/persistence';

describe('Milestone 4.0 — Security Save Clamping & Laptop Rune Auto-Aim', () => {
  it('sanitizes and clamps tampered localStorage saves against console injection', () => {
    const fakeStore = new Map<string, string>();
    const prevWindow = (globalThis as Record<string, unknown>).window;
    (globalThis as Record<string, unknown>).window = {
      localStorage: {
        getItem: (k: string) => fakeStore.get(k) ?? null,
        setItem: (k: string, v: string) => fakeStore.set(k, v),
      },
    };

    try {
      fakeStore.set(
        'survivor_hardcore_depot_v1',
        JSON.stringify({
          version: 1,
          gold: 999999999999,
          stash: [
            { itemId: 'health_potion', count: 50000 },
            { itemId: 'fake_hacked_sword', count: 99 },
          ],
          bestiaryKills: { rat: 99999999, fake_monster: 500 },
          discoveredRelics: ['time_ring', 'nonexistent_relic'],
          characters: [
            {
              id: 'h1',
              name: 'Hacker',
              vocationId: 'knight',
              level: 9999,
              xp: -50,
              meleeSkill: 5000,
              magicLevel: 999,
            },
          ],
        }),
      );

      const loaded = loadDepot();
      expect(loaded.gold).toBe(9_999_999);
      expect(loaded.stash).toEqual([{ itemId: 'health_potion', count: 999 }]);
      expect(loaded.bestiaryKills).toEqual({ rat: 999_999 });
      expect(loaded.discoveredRelics).toEqual(['time_ring']);
      expect(loaded.characters[0]!.level).toBe(200);
      expect(loaded.characters[0]!.xp).toBe(0);
      expect(loaded.characters[0]!.meleeSkill).toBe(150);
      expect(loaded.characters[0]!.magicLevel).toBe(150);
    } finally {
      (globalThis as Record<string, unknown>).window = prevWindow;
    }
  });

  it('auto-aims Fireball Rune [X] and Arcane Wall Rune [C] even when cursor is untouched at (0,0)', () => {
    const sim = new GameSimulation({ vocationId: 'adventurer', seed: 4001 });
    const rat = sim.spawnMonster('rat', sim.player.x + 88, sim.player.y);
    const hpBefore = rat.hp;

    // Cursor untouched at (0,0) far away on solid border wall — Fireball Rune MUST still hit the visible Rat!
    const fbRes = tryCastSpell(sim, 'rune_fireball', 0, 0, false);
    expect(fbRes).toBe('executed');
    expect(rat.hp).toBeLessThan(hpBefore);

    // Wait out support/attack cooldown and cast Arcane Wall Rune with cursor at (0,0) -> places defensively!
    sim.player.groupCooldowns.support = 0;
    sim.player.spellCooldowns['rune_barrier'] = 0;
    const wallRes = tryCastSpell(sim, 'rune_barrier', 0, 0, false);
    expect(wallRes).toBe('executed');
    expect(sim.map.tempWalls.length).toBeGreaterThanOrEqual(1);
    expect(sim.map.tempWalls.length).toBeLessThanOrEqual(3);
  });
});

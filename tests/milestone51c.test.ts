import { describe, expect, it } from 'vitest';
import { DarkMedievalMusicEngine } from '../src/audio/music';
import { RetroSfxEngine } from '../src/audio/sfx';
import { tryCastSpell } from '../src/sim/casting';
import { applyDamageToPlayer, applyStatus, hasStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import {
  createDefaultDepot,
  createNewCharacterProfile,
  selectActiveCharacter,
  type DepotState,
} from '../src/storage/persistence';

describe('Milestone 5.1C — Pure Polish, Audio & P0–P2 QA Fixes', () => {
  it('isolates activeBlessings and forge imbuements cleanly when switching heroes via selectActiveCharacter', () => {
    const base = createDefaultDepot();
    const heroA = {
      ...createNewCharacterProfile('Aldric', 'crimson'),
      activeBlessings: ['preservation' as const, 'phoenix' as const],
      activeImbuements: {
        weapon: { id: 'vampiric_leech' as const, tier: 2 as const },
      },
    };
    const heroB = createNewCharacterProfile('Lyra', 'sapphire');

    const depotWithBoth: DepotState = {
      ...base,
      characters: [heroA, heroB],
    };

    const selectedA = selectActiveCharacter(depotWithBoth, heroA.id);
    expect(selectedA.activeBlessings).toEqual(['preservation', 'phoenix']);
    expect(selectedA.forge.activeImbuements.weapon?.id).toBe('vampiric_leech');

    const selectedB = selectActiveCharacter(selectedA, heroB.id);
    expect(selectedB.activeCharacterId).toBe(heroB.id);
    expect(selectedB.activeBlessings).toEqual([]);
    expect(selectedB.forge.activeImbuements).toEqual({});
  });

  it('applies resist_shred on Druid briar_spike projectile impact', () => {
    const sim = new GameSimulation({
      vocationId: 'druid',
      seed: 5101,
      startingLevel: 4,
    });
    const mob = sim.spawnMonster('cyclops', sim.player.x + 80, sim.player.y);
    const cast = tryCastSpell(sim, 'briar_spike', mob.x, mob.y, true);
    expect(cast).toBe('executed');

    for (let i = 0; i < 30; i++) {
      sim.step(
        {
          moveX: 0,
          moveY: 0,
          aimWorldX: mob.x,
          aimWorldY: mob.y,
          actions: [],
        },
        FIXED_DT,
      );
    }

    expect(hasStatus(mob.statuses, 'resist_shred')).toBe(true);
    expect(hasStatus(mob.statuses, 'poison')).toBe(true);
  });

  it('triggers arcane-blue hit flash when Mana Shield absorbs incoming damage', () => {
    const sim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 5102,
      startingLevel: 5,
    });
    sim.player.mana = 200;
    applyStatus(sim.player.statuses, 'magic_shield', 12, 1);

    applyDamageToPlayer(sim, 30, 'fire', false, 'Dragon');
    expect(sim.player.hitFlashTimer).toBeGreaterThan(0);
    expect(sim.player.hitFlashMana).toBe(true);
  });

  it('emits geometric metadata on Boss Phase II beam and donut detonations', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 5103,
      startingLevel: 10,
    });
    sim.delayedHazards.push({
      id: 999,
      x: sim.player.x + 240,
      y: sim.player.y,
      radius: 170,
      innerRadius: 84,
      remaining: 0.01,
      duration: 1.5,
      damage: 45,
      element: 'death',
      label: 'Ring of Death',
      shape: 'donut',
    });

    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x,
        aimWorldY: sim.player.y,
        actions: [],
      },
      FIXED_DT,
    );

    const events = sim.drainEvents();
    const exp = events.find((e) => e.type === 'molten_explosion');
    expect(exp).toBeDefined();
    if (exp && exp.type === 'molten_explosion') {
      expect(exp.shape).toBe('donut');
      expect(exp.element).toBe('death');
      expect(exp.innerRadius).toBe(84);
    }
  });

  it('instantiates acoustic DarkMedievalMusicEngine & RetroSfxEngine safely in headless test env', () => {
    const music = new DarkMedievalMusicEngine();
    const sfx = new RetroSfxEngine();
    music.setTheme('silent');
    music.muted = false;
    sfx.muted = true;
    music.destroy();
    expect(sfx.muted).toBe(true);
  });
});

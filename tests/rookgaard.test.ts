import { describe, expect, it } from 'vitest';
import { tryCastSpell } from '../src/sim/casting';
import { applyStatus, computePlayerStats, hasStatus } from '../src/sim/combat';
import { computeXpToNext, GameSimulation } from '../src/sim/engine';
import {
  applyCharacterVocationChoice,
  bankRunLootToDepot,
  createNewCharacterProfile,
  getActiveCharacter,
  loadDepot,
} from '../src/storage/persistence';

describe('Milestone 3.0 — Classic Tibia Rookgaard Lv.1 Adventurer -> Lv.8 Oracle Awakening', () => {
  it('starts a new unique character as Level 1 Novice Adventurer with Rookgaard starter kit', () => {
    const profile = createNewCharacterProfile('Alderon', 'crimson');
    expect(profile.name).toBe('Alderon');
    expect(profile.vocationId).toBe('adventurer');
    expect(profile.level).toBe(1);

    const sim = new GameSimulation({
      vocationId: profile.vocationId,
      startingLevel: profile.level,
      startingXp: profile.xp,
      seed: 101,
    });
    expect(sim.player.vocationId).toBe('adventurer');
    expect(sim.player.equipment.weapon).toBe('short_sword');
    expect(sim.player.equipment.shield).toBe('wooden_buckler');
    expect(sim.player.equipment.armor).toBe('leather_tunic');
    expect(sim.player.unlockedSpells).toContain('adventurer_strike');
    expect(sim.player.unlockedSpells).toContain('adventurer_mend');
    expect(computeXpToNext(1, 'adventurer')).toBeLessThan(computeXpToNext(1, 'knight'));
  });

  it('triggers Oracle Vocation Awakening at Level 8 and permanently transforms gear & spells while keeping looted relics', () => {
    const sim = new GameSimulation({
      vocationId: 'adventurer',
      startingLevel: 7,
      startingXp: computeXpToNext(7, 'adventurer') - 10,
      carriedEquipment: { boots: 'boots_of_haste' },
      seed: 202,
    });

    const rat = sim.spawnMonster('rat', sim.player.x + 28, sim.player.y);
    rat.hp = 1;
    sim.handleMonsterKilled(rat);

    expect(sim.player.level).toBe(8);
    expect(sim.phase).toBe('vocation_awakening');

    sim.chooseVocation('sorcerer');
    expect(sim.phase).toBe('playing');
    expect(sim.player.vocationId).toBe('sorcerer');
    expect(sim.player.equipment.weapon).toBe('wand_of_vortex');
    expect(sim.player.equipment.armor).toBe('spirit_cloak');
    expect(sim.player.equipment.shield).toBe('spellbook_enlightenment');
    expect(sim.player.equipment.boots).toBe('boots_of_haste');
    expect(sim.player.unlockedSpells).toContain('flame_strike');
    expect(sim.player.unlockedSpells).toContain('fire_wave');
    expect(sim.player.hp).toBe(sim.player.maxHp);
    expect(sim.player.mana).toBe(sim.player.maxMana);
  });

  it('persists Level & Skills across runs and applies a 10% current-level XP penalty on death without de-leveling', () => {
    const hero = createNewCharacterProfile('Kaelis', 'sapphire');
    const baseDepot = loadDepot();
    const depotWithHero = {
      ...baseDepot,
      characters: [hero],
      activeCharacterId: hero.id,
      heroName: hero.name,
      lastVocation: hero.vocationId,
    };

    const afterDeath = bankRunLootToDepot(
      depotWithHero,
      200,
      { weapon: 'short_sword' },
      [],
      {
        vocationId: 'adventurer',
        level: 5,
        elapsedSeconds: 180,
        kills: 42,
        gold: 200,
        floorNumber: 1,
        bossDefeated: false,
        killerName: 'Cyclops',
      },
      false,
      {
        died: true,
        characterProgress: {
          level: 5,
          xp: 120,
          xpToNext: 200,
          vocationId: 'adventurer',
          meleeSkill: 18.5,
          distanceSkill: 14.2,
          shieldingSkill: 17.8,
          magicLevel: 5.4,
        },
      },
    );

    const saved = getActiveCharacter(afterDeath)!;
    expect(saved.level).toBe(5);
    expect(saved.xp).toBe(100); // 120 - 10% of 200 (20) = 100; never de-levels!
    expect(saved.meleeSkill).toBeCloseTo(18.5, 2);

    const awakened = applyCharacterVocationChoice(afterDeath, saved.id, 'paladin');
    const pal = getActiveCharacter(awakened)!;
    expect(pal.vocationId).toBe('paladin');
    expect(pal.level).toBe(8);
    expect(pal.distanceSkill).toBeGreaterThanOrEqual(24);
  });

  it('does NOT auto-promote heroes for free at Level 10 (Temple Promotion only)', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      startingLevel: 10,
      isPromoted: false,
      seed: 303,
    });
    expect(sim.player.level).toBe(10);
    expect(sim.player.isPromoted).toBe(false);
  });

  it('Purify cleanses Poison, Burn, Drunk & Paralyze and grants 2s ailment immunity', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 304 });
    applyStatus(sim.player.statuses, 'poison', 6, 4);
    applyStatus(sim.player.statuses, 'burn', 6, 4);
    applyStatus(sim.player.statuses, 'drunk', 6, 1);
    applyStatus(sim.player.statuses, 'paralyze', 4, 0.4);

    const res = tryCastSpell(sim, 'cure_poison', sim.player.x, sim.player.y);
    expect(res).toBe('executed');
    expect(hasStatus(sim.player.statuses, 'poison')).toBe(false);
    expect(hasStatus(sim.player.statuses, 'burn')).toBe(false);
    expect(hasStatus(sim.player.statuses, 'drunk')).toBe(false);
    expect(hasStatus(sim.player.statuses, 'paralyze')).toBe(false);
    expect(hasStatus(sim.player.statuses, 'purify_ward')).toBe(true);

    // Ward blocks immediate re-application of poison!
    applyStatus(sim.player.statuses, 'poison', 5, 4);
    expect(hasStatus(sim.player.statuses, 'poison')).toBe(false);
  });

  it('Radiant Lantern grants +8% crit chance and reveals nearby invisible Shadow Warlocks', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 305 });
    const warlock = sim.spawnMonster('shadow_warlock', sim.player.x + 110, sim.player.y);
    applyStatus(warlock.statuses, 'invisible', 5, 1);
    expect(hasStatus(warlock.statuses, 'invisible')).toBe(true);

    const res = tryCastSpell(sim, 'lantern_light', sim.player.x, sim.player.y);
    expect(res).toBe('executed');
    expect(computePlayerStats(sim.player).critChance).toBeCloseTo(0.08, 3);
    expect(hasStatus(warlock.statuses, 'invisible')).toBe(false);
  });
});

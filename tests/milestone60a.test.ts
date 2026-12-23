import { describe, expect, it } from 'vitest';
import { BLESSINGS } from '../src/data/blessings';
import {
  canVocationEquip,
  getClassUniqueIds,
  getItemDef,
  pickSmartBiasedRelic,
} from '../src/data/items';
import { getMonsterDef } from '../src/data/monsters';
import { getSpellDef } from '../src/data/spells';
import { tryCastSpell, tryUsePotion } from '../src/sim/casting';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus, computePlayerStats } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import {
  bankRunLootToDepot,
  createDefaultDepot,
  createNewCharacterProfile,
  getActiveCharacter,
  selectActiveCharacter,
} from '../src/storage/persistence';
import { getItemIconUrl } from '../src/ui/spellIcons';

describe('Milestone 6.0A — True Hardcore Combat, Stakes, Strict Class Locks & 12 Build-Defining Uniques', () => {
  it('enforces strict vocation locks across all equip paths & 2H Bow/Crossbow vs Shield pairing', () => {
    // Sorcerer cannot equip Knight swords or heavy plate
    expect(canVocationEquip('sorcerer', 'abyssal_blade').ok).toBe(false);
    expect(canVocationEquip('sorcerer', 'runed_plate_armor').ok).toBe(false);
    expect(canVocationEquip('sorcerer', 'voidsilk_archrobe').ok).toBe(true);
    expect(canVocationEquip('sorcerer', 'codex_of_the_tempest').ok).toBe(true);

    // Paladin 2H Crossbow pairs with Quivers, NOT Shields
    expect(canVocationEquip('paladin', 'barbed_quiver', { weapon: 'elven_crossbow' }).ok).toBe(true);
    expect(canVocationEquip('paladin', 'dragon_shield', { weapon: 'elven_crossbow' }).ok).toBe(false);
    expect(canVocationEquip('paladin', 'inquisitors_aegis_buckler', { weapon: 'dawnbreaker_spear' }).ok).toBe(true);

    // In-run equipFromBackpack rejects off-class weapons
    const sorc = new GameSimulation({ vocationId: 'sorcerer', seed: 601 });
    sorc.player.backpack.push({ itemId: 'abyssal_blade', count: 1 });
    expect(sorc.equipFromBackpack('abyssal_blade')).toBe(false);
    expect(sorc.player.equipment.weapon).toBe('wand_of_vortex');

    // Run-start hydration rejects incompatible carried gear cleanly into backpack
    const hydrated = new GameSimulation({
      vocationId: 'sorcerer',
      carriedEquipment: { weapon: 'abyssal_blade', armor: 'cinderweave_mantle' },
      seed: 602,
    });
    expect(hydrated.player.equipment.weapon).toBe('wand_of_vortex');
    expect(hydrated.player.equipment.armor).toBe('cinderweave_mantle');
    expect(hydrated.player.backpack.some((s) => s.itemId === 'abyssal_blade')).toBe(true);

    // Lv.8 Awakening strips incompatible pre-Lv.8 gear into backpack
    const adv = new GameSimulation({ vocationId: 'adventurer', startingLevel: 8, seed: 603 });
    adv.player.equipment.weapon = 'short_sword';
    adv.player.equipment.shield = 'wooden_buckler';
    adv.chooseVocation('sorcerer');
    expect(adv.player.equipment.weapon).toBe('wand_of_vortex');
    expect(adv.player.equipment.shield).toBe('spellbook_enlightenment');
  });

  it('ships 16 new class Armors/Offhands + 12 Build-Defining Class Uniques (3 per class) with valid icons & 65% smart bias', () => {
    expect(getClassUniqueIds()).toHaveLength(12);
    expect(getClassUniqueIds('knight')).toHaveLength(3);
    expect(getClassUniqueIds('sorcerer')).toHaveLength(3);
    expect(getClassUniqueIds('paladin')).toHaveLength(3);
    expect(getClassUniqueIds('druid')).toHaveLength(3);

    for (const id of getClassUniqueIds()) {
      const def = getItemDef(id)!;
      expect(def.isClassUnique).toBe(true);
      expect(def.uniqueSummary?.length).toBeGreaterThan(20);
      expect(def.uniqueTradeoff?.length).toBeGreaterThan(10);
      expect(getItemIconUrl(id)).toBe(`/assets/items/${id}.png`);
    }

    // 65% smart-biased relic picker favors active vocation while still rolling off-class drops
    const pool = ['abyssal_blade', 'voidsilk_archrobe', 'starfall_quiver', 'elderwood_shroud'];
    let ownHits = 0;
    let seed = 0.01;
    for (let i = 0; i < 100; i++) {
      seed = (seed + 0.01) % 1;
      const pick = pickSmartBiasedRelic(pool, 'sorcerer', () => seed, 0.65);
      if (pick === 'voidsilk_archrobe') ownHits += 1;
    }
    expect(ownHits).toBeGreaterThan(55);
    expect(ownHits).toBeLessThan(80);
  });

  it('fixes Sorcerer supremacy: Boss Energy resists, capped Arcane Barrier shatter, Full Heal 3.5s CD, Potion 2.2s CD & Veteran scaling', () => {
    expect(getMonsterDef('cinderlord').resistances.energy).toBe(0.3);
    expect(getMonsterDef('arch_lich').resistances.energy).toBe(0.45);
    expect(getMonsterDef('pyre_wyrm').resistances.energy).toBe(0.35);
    expect(getMonsterDef('abyssal_overlord').resistances.energy).toBe(0.5);
    expect(getSpellDef('heal_full')?.cooldown).toBe(3.5);
    expect(getSpellDef('arcane_shield')?.cooldown).toBe(16.0);

    // Finite Arcane Barrier shatters at 45% Max MP even when Sorcerer still has plenty of Mana!
    const sorc = new GameSimulation({ vocationId: 'sorcerer', startingLevel: 12, seed: 604 });
    const stats = computePlayerStats(sorc.player);
    expect(tryCastSpell(sorc, 'arcane_shield', sorc.player.x, sorc.player.y)).toBe('executed');
    expect(sorc.player.spellCooldowns['arcane_shield']).toBeGreaterThanOrEqual(10.0);
    expect(sorc.player.arcaneBarrier).toBe(stats.arcaneBarrierCap);
    const startHp = sorc.player.hp;
    // Hit larger than barrier cap overflows directly into HP and shatters the barrier!
    applyDamageToPlayer(sorc, stats.arcaneBarrierCap + 60, 'death', false, 'Arch-Lich');
    expect(sorc.player.arcaneBarrier).toBe(0);
    expect(sorc.player.hp).toBeLessThan(startHp);

    // Tightened 2.2s Potion Cooldown
    expect(tryUsePotion(sorc, 'hp')).toBe('executed');
    expect(sorc.player.groupCooldowns.potion).toBeCloseTo(2.2, 2);

    // Veteran Threat Floor scales monsters when an over-leveled Lv.20 hero enters Floor -1
    const vet = new GameSimulation({ vocationId: 'sorcerer', floorNumber: 1, startingLevel: 20, seed: 605 });
    expect(vet.getVeteranHpScale()).toBeGreaterThan(1.4);
    expect(vet.getVeteranDamageScale()).toBeGreaterThan(1.3);
  });

  it('enforces True Hardcore Stakes: AoL rescues equipped gear ONLY, Phoenix drops 50% gold, 10% XP death penalty prevented by Blessings', () => {
    expect(BLESSINGS.phoenix.cost).toBe(900);

    // Phoenix revives at 25% HP and drops 50% unbanked gold
    const sim = new GameSimulation({
      vocationId: 'knight',
      activeBlessings: ['phoenix'],
      startingGold: 400,
      seed: 606,
    });
    sim.player.hp = 10;
    applyDamageToPlayer(sim, 999, 'fire', false, 'Cinderlord');
    expect(sim.phase).toBe('playing');
    expect(sim.player.gold).toBe(200);
    expect(sim.player.hp).toBe(Math.round(sim.player.maxHp * 0.25));

    // AoL on death saves EQUIPPED relics only — NEVER backpack loot or unbanked gold!
    const baseDepot = createDefaultDepot();
    const hero = createNewCharacterProfile('HardcoreTest', 'crimson');
    const depot = selectActiveCharacter({ ...baseDepot, characters: [hero] }, hero.id);
    const summary = {
      vocationId: 'knight' as const,
      level: 10,
      elapsedSeconds: 100,
      kills: 20,
      gold: 500,
      floorNumber: 2,
      bossDefeated: false,
      killerName: 'Vampire',
      protectedByAoL: true,
    };
    const afterAoLDeath = bankRunLootToDepot(
      depot,
      500,
      { weapon: 'abyssal_blade' },
      [{ itemId: 'boots_of_haste', count: 1 }],
      summary,
      true,
      {
        died: true,
        characterProgress: {
          vocationId: 'knight',
          level: 10,
          xp: 500,
          xpToNext: 1000,
          meleeSkill: 20,
          distanceSkill: 10,
          shieldingSkill: 20,
          magicLevel: 5,
        },
      },
    );
    expect(afterAoLDeath.gold).toBe(depot.gold); // Unbanked gold LOST
    expect(afterAoLDeath.stash.some((s) => s.itemId === 'abyssal_blade')).toBe(true); // Equipped gear SAVED
    expect(afterAoLDeath.stash.some((s) => s.itemId === 'boots_of_haste')).toBe(false); // Backpack loot LOST
    expect(getActiveCharacter(afterAoLDeath)?.xp).toBe(400); // Unblessed 10% XP penalty applied!

    // Holding any Blessing prevents the 10% XP death setback!
    const blessedDepot = {
      ...depot,
      characters: depot.characters.map((c) => ({ ...c, activeBlessings: ['wisdom' as const] })),
    };
    const afterBlessedDeath = bankRunLootToDepot(blessedDepot, 0, {}, [], summary, false, {
      died: true,
      characterProgress: {
        vocationId: 'knight',
        level: 10,
        xp: 500,
        xpToNext: 1000,
        meleeSkill: 20,
        distanceSkill: 10,
        shieldingSkill: 20,
        magicLevel: 5,
      },
    });
    expect(getActiveCharacter(afterBlessedDeath)?.xp).toBe(500);
  });

  it('wires Build-Defining Class Uniques: Inferno Spellblade 360° nova, Thornbound pulse, Blood Oaths bloodcast & Glacial Shatter', () => {
    // 1. Inferno Spellblade: Fire Wave becomes 360° point-blank nova hitting enemies behind you & siphoning Arcane Barrier!
    const battleMage = new GameSimulation({
      vocationId: 'sorcerer',
      carriedEquipment: { weapon: 'inferno_spellblade' },
      seed: 607,
    });
    const behindMob = battleMage.spawnMonster('rat', battleMage.player.x - 50, battleMage.player.y);
    battleMage.player.arcaneBarrier = 0;
    // Aim strictly RIGHT (+x) — normal cone misses enemies behind (-x), 360° Spellblade nova hits!
    expect(tryCastSpell(battleMage, 'fire_wave', battleMage.player.x + 100, battleMage.player.y, true)).toBe('executed');
    expect(behindMob.hp).toBeLessThan(behindMob.maxHp);
    expect(battleMage.player.arcaneBarrier).toBeGreaterThan(0);

    // 2. Grimoire of Blood Oaths: below 50% HP casts spells using HP when Mana is 0!
    const bloodSorc = new GameSimulation({
      vocationId: 'sorcerer',
      carriedEquipment: { shield: 'grimoire_of_blood_oaths' },
      seed: 608,
    });
    bloodSorc.player.hp = Math.floor(bloodSorc.player.maxHp * 0.4);
    bloodSorc.player.mana = 0;
    const hpBefore = bloodSorc.player.hp;
    expect(tryCastSpell(bloodSorc, 'flame_strike', bloodSorc.player.x + 80, bloodSorc.player.y, true)).toBe('executed');
    expect(bloodSorc.player.hp).toBeLessThan(hpBefore);

    // 3. Thornbound Demonplate: melee hit triggers AoE bleed pulse & shaves Whirlwind Cleave CD
    const thornsKnight = new GameSimulation({
      vocationId: 'knight',
      carriedEquipment: { armor: 'thornbound_demonplate' },
      seed: 609,
    });
    const mob = thornsKnight.spawnMonster('cyclops', thornsKnight.player.x + 40, thornsKnight.player.y);
    thornsKnight.player.spellCooldowns['whirlwind_cleave'] = 3.0;
    applyDamageToPlayer(thornsKnight, 40, 'physical', true, 'Cyclops', mob.id);
    expect(mob.hp).toBeLessThan(mob.maxHp);
    expect(thornsKnight.player.spellCooldowns['whirlwind_cleave']).toBeCloseTo(2.6, 2);

    // 4. Chalice of Eternal Winter: Chilled enemy dropping below 25% HP shatters instantly!
    const cryoDruid = new GameSimulation({
      vocationId: 'druid',
      carriedEquipment: { shield: 'chalice_of_eternal_winter' },
      seed: 610,
    });
    const target = cryoDruid.spawnMonster('cyclops', cryoDruid.player.x + 60, cryoDruid.player.y);
    const neighbor = cryoDruid.spawnMonster('cyclops', target.x + 40, target.y);
    applyStatus(target.statuses, 'chill', 4.0, 0.35);
    target.hp = Math.round(target.maxHp * 0.24);
    applyDamageToMonster(cryoDruid, target, 10, 'ice', 0, 0);
    expect(target.hp).toBeLessThanOrEqual(0);
    expect(neighbor.hp).toBeLessThan(neighbor.maxHp);
  });
});

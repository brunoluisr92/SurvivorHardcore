import { describe, expect, it } from 'vitest';
import { getKarmaTier, resolveKillerMonsterId, type FallenHeroGrave } from '../src/data/graves';
import { applyDamageToMonster } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import { activateProp } from '../src/sim/props';
import { bankRunLootToDepot, createDefaultDepot } from '../src/storage/persistence';
import { getActionIconUrl, getItemIconUrl } from '../src/ui/spellIcons';

describe('Milestone 4.2 — HD-2D Icon Visual Unity', () => {
  it('routes all active spells to transparent HD-2D /assets/spells/*.png emblems', () => {
    expect(getActionIconUrl('whirlwind_cleave')).toBe('/assets/spells/whirlwind_cleave.png');
    expect(getActionIconUrl('fire_wave')).toBe('/assets/spells/fire_wave.png');
    expect(getActionIconUrl('holy_bolt')).toBe('/assets/spells/holy_bolt.png');
    expect(getActionIconUrl('eternal_winter')).toBe('/assets/spells/eternal_winter.png');
    expect(getActionIconUrl('lantern_light')).toBe('/assets/spells/lantern_light.png');
    expect(getActionIconUrl('haste')).toBe('/assets/spells/haste.png');
    expect(getActionIconUrl('adventurer_strike')).toBe('/assets/spells/adventurer_strike.png');
    expect(getActionIconUrl('adventurer_mend')).toBe('/assets/spells/adventurer_mend.png');
  });

  it('maps distinct chase relics & rings to unique transparent HD-2D item PNGs', () => {
    expect(getItemIconUrl('dragon_shield')).toBe('/assets/items/dragon_shield.png');
    expect(getItemIconUrl('serpent_sword')).toBe('/assets/items/serpent_sword.png');
    expect(getItemIconUrl('dragon_ham')).toBe('/assets/items/dragon_ham.png');
    expect(getItemIconUrl('short_sword')).toBe('/assets/items/short_sword.png');
    expect(getItemIconUrl('wooden_buckler')).toBe('/assets/items/wooden_buckler.png');
    expect(getItemIconUrl('leather_tunic')).toBe('/assets/items/leather_tunic.png');
    expect(getItemIconUrl('wand_of_inferno')).toBe('/assets/items/wand_of_inferno.png');
    expect(getItemIconUrl('elven_crossbow')).toBe('/assets/items/elven_crossbow.png');
    expect(getItemIconUrl('glacial_rod')).toBe('/assets/items/glacial_rod.png');
    expect(getItemIconUrl('knight_armor')).toBe('/assets/items/knight_armor.png');
    expect(getItemIconUrl('dragon_scale_mail')).toBe('/assets/items/dragon_scale_mail.png');
    expect(getItemIconUrl('cheese')).toBe('/assets/items/cheese.png');
    expect(getItemIconUrl('ham')).toBe('/assets/items/ham.png');
    expect(getItemIconUrl('time_ring')).toBe('/assets/items/time_ring.png');
    expect(getItemIconUrl('might_ring')).toBe('/assets/items/might_ring.png');
    expect(getItemIconUrl('energy_ring')).toBe('/assets/items/energy_ring.png');
    expect(getItemIconUrl('dwarven_ring')).toBe('/assets/items/dwarven_ring.png');
    expect(getItemIconUrl('stealth_ring')).toBe('/assets/items/stealth_ring.png');
  });
});

describe('Milestone 4.2 — Fallen Hero Tombstones & Consecration Karma', () => {
  it('spawns 1 Fallen Hero Tombstone per floor and awakens its Enraged Killer on activation', () => {
    const customGrave: FallenHeroGrave = {
      id: 'grave_test_1',
      heroName: 'Sir Aldric',
      level: 12,
      vocationId: 'knight',
      floorNumber: 1,
      killerId: 'cyclops',
      killerName: 'Cyclops',
      droppedItemId: 'fire_sword',
      goldValue: 180,
      isRemotePlayer: true,
      createdAt: 1,
    };
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 101,
      startingLevel: 10,
      availableGraves: [customGrave],
    });
    const tomb = sim.props.find((p) => p.kind === 'tombstone');
    expect(tomb).toBeDefined();
    expect(tomb?.grave?.heroName).toBe('Sir Aldric');

    expect(activateProp(sim, tomb!)).toBe(true);
    expect(tomb?.state).toBe('active_ambush');
    const guardian = sim.monsters.find((m) => m.tombstonePropId === tomb!.id);
    expect(guardian).toBeDefined();
    expect(guardian?.eliteAffix).toBeDefined();

    // Slaying the Enraged Killer queues Expedition Rank Level-Up cleanly into Tombstone Choice!
    applyDamageToMonster(sim, guardian!, guardian!.maxHp + 200, 'physical', 0, 0, false);
    if (sim.phase === 'level_up') {
      sim.applyUpgradeChoice(sim.pendingUpgradeChoices[0]!.id);
    }
    expect(sim.phase).toBe('tombstone_choice');
    expect(sim.pendingTombstonePropId).toBe(tomb!.id);

    // Consecrate heals 50% HP/MP, sets tomb.consecrated, increments karma & records remote tribute
    sim.player.hp = 20;
    sim.player.mana = 10;
    sim.resolveTombstoneChoice('consecrate');
    expect(tomb?.consecrated).toBe(true);
    expect(tomb?.state).toBe('used');
    expect(sim.consecratedThisRun).toBe(1);
    expect(sim.consecratedRemoteGraves).toHaveLength(1);
    expect(sim.player.hp).toBeGreaterThan(20);
    expect(sim.player.mana).toBeGreaterThan(10);
  });

  it('plundering a cleared Fallen Hero Tombstone bursts out its chase Relic and Gold', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 202, startingLevel: 10 });
    const tomb = sim.props.find((p) => p.kind === 'tombstone')!;
    activateProp(sim, tomb);
    const guardian = sim.monsters.find((m) => m.tombstonePropId === tomb.id)!;
    applyDamageToMonster(sim, guardian, guardian.maxHp + 200, 'physical', 0, 0, false);
    if (sim.phase === 'level_up') {
      sim.applyUpgradeChoice(sim.pendingUpgradeChoices[0]!.id);
    }

    sim.resolveTombstoneChoice('plunder');
    expect(sim.phase).toBe('playing');
    expect(tomb.state).toBe('used');
    expect(tomb.consecrated).toBeFalsy();
    expect(sim.lootDrops.some((d) => d.itemId === tomb.grave?.droppedItemId)).toBe(true);
    expect(sim.lootDrops.some((d) => d.isGold)).toBe(true);

    // Also verify simultaneous Level-Up queues cleanly into Tombstone Choice without swallowing it!
    const simLow = new GameSimulation({ vocationId: 'knight', seed: 204, startingLevel: 1 });
    const tombLow = simLow.props.find((p) => p.kind === 'tombstone')!;
    activateProp(simLow, tombLow);
    const gLow = simLow.monsters.find((m) => m.tombstonePropId === tombLow.id)!;
    applyDamageToMonster(simLow, gLow, gLow.maxHp + 200, 'physical', 0, 0, false);
    expect(simLow.phase).toBe('level_up');
    expect(simLow.pendingTombstonePropId).toBe(tombLow.id);
    simLow.applyUpgradeChoice(simLow.pendingUpgradeChoices[0]!.id);
    expect(simLow.phase).toBe('tombstone_choice');
  });

  it('tracks Karma Tiers (1 / 5 / 15), Saint Shrine Heal bonus, and records unprotected deaths as Graves', () => {
    expect(getKarmaTier(0)).toBeNull();
    expect(getKarmaTier(1)?.title).toBe('Gravekeeper');
    expect(getKarmaTier(5)?.title).toBe('Soul Warden');
    expect(getKarmaTier(5)?.hasSanctuaryHalo).toBe(true);
    expect(getKarmaTier(15)?.title).toBe('Saint of Ashgate');
    expect(getKarmaTier(15)?.shrineHealBonusPct).toBe(0.05);
    expect(resolveKillerMonsterId("Dragon's Fire Wave", 1)).toBe('dragon');

    // Saint of Ashgate (15 Karma) heals 75% HP at Healing Fountain instead of 70%
    const sim = new GameSimulation({ vocationId: 'knight', seed: 303, consecrationKarma: 15 });
    const healShrine = {
      id: 9999,
      kind: 'shrine_heal' as const,
      x: sim.player.x,
      y: sim.player.y,
      radius: 18,
      state: 'intact' as const,
      guardiansRemaining: 0,
      label: 'Healing Fountain',
    };
    sim.player.hp = 10;
    activateProp(sim, healShrine);
    expect(sim.player.hp).toBe(10 + Math.round(sim.player.maxHp * 0.75));

    // Unprotected death records a FallenHeroGrave + persists consecrationKarma
    const depot = createDefaultDepot();
    const after = bankRunLootToDepot(
      depot,
      150,
      { weapon: 'fire_sword' },
      [],
      {
        vocationId: 'knight',
        level: 10,
        elapsedSeconds: 95,
        kills: 32,
        gold: 150,
        floorNumber: 1,
        bossDefeated: false,
        killerName: "Dragon's Fire Wave",
      },
      false,
      { died: true, consecratedCount: 2, heroName: 'Testx' },
    );
    expect(after.consecrationKarma).toBe(2);
    expect(after.fallenGraves).toHaveLength(1);
    expect(after.fallenGraves[0]?.heroName).toBe('Testx');
    expect(after.fallenGraves[0]?.droppedItemId).toBe('fire_sword');
  });
});

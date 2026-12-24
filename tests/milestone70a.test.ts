import { describe, expect, it } from 'vitest';
import {
  AFFIX_LIST,
  applyAbyssalCorruption,
  applyChaosReforge,
  applyExaltSlam,
  computeDropItemLevel,
  computeGearInstanceBonuses,
  formatAffixRoll,
  rollGearInstance,
} from '../src/data/affixes';
import { computePlayerStats } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import {
  bankRunLootToDepot,
  bulkSalvageDuplicateGear,
  bulkSalvageOffClassGear,
  bulkSellCommonUncommonGear,
  createDefaultDepot,
  forgeCraftingOrb,
  salvageGearInstance,
  sanitizeDepotObject,
  sellGearInstance,
  toggleGearFavorite,
  useCraftingOrbOnGear,
} from '../src/storage/persistence';

describe('Milestone 7.0A — Rolled Gear Affixes, 3-Orb Hardcore Crafting & 5-Tab Vault', () => {
  it('rolls unique GearInstances with slot-valid Prefixes & Suffixes scaled by rarity and Item Level', () => {
    expect(AFFIX_LIST.length).toBeGreaterThanOrEqual(20);
    expect(computeDropItemLevel(5, { isBoss: true, isTerrorized: true })).toBeGreaterThanOrEqual(14);

    let s = 1337;
    const rng = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0x100000000;
    };

    const rareSword = rollGearInstance('serpent_sword', 6, rng);
    const uniquePlate = rollGearInstance('thornbound_demonplate', 14, rng);
    expect(rareSword.affixes).toHaveLength(2);
    expect(uniquePlate.affixes).toHaveLength(3);
    expect(uniquePlate.affixes.every((a) => a.tier >= 3)).toBe(true);
    expect(formatAffixRoll(uniquePlate.affixes[0]!)).toContain('T');
  });

  it('applies rolled GearInstance affixes and Corrupted Implicits cleanly into computePlayerStats()', () => {
    const baseSim = new GameSimulation({ vocationId: 'sorcerer', startingLevel: 15, seed: 70 });
    const baseStats = computePlayerStats(baseSim.player);

    const rolledRobe = {
      uid: 'test_robe_1',
      itemId: 'voidsilk_archrobe',
      itemLevel: 14,
      affixes: [
        { affixId: 'magic_level' as const, tier: 4 as const, value: 4 },
        { affixId: 'crit_chance' as const, tier: 4 as const, value: 10 },
        { affixId: 'gold_find' as const, tier: 4 as const, value: 30 },
      ],
      corrupted: true,
      corruptedImplicit: { id: 'corrupt_shield_target' as const, value: 1 },
    };

    const gearedSim = new GameSimulation({
      vocationId: 'sorcerer',
      startingLevel: 15,
      carriedGearInstances: { armor: rolledRobe },
      seed: 70,
    });
    const gearedStats = computePlayerStats(gearedSim.player);
    expect(gearedStats.magicLevel).toBeGreaterThanOrEqual(baseStats.magicLevel + 4);
    expect(gearedStats.critChance).toBeGreaterThanOrEqual(baseStats.critChance + 0.1);
    expect(gearedStats.goldFindMult).toBeCloseTo(1.3, 2);
    expect(gearedStats.maxShieldTargets).toBe(baseStats.maxShieldTargets + 1);
  });

  it('implements 3-Orb Hardcore Crafting (Chaos Reforge, Exalt Slam, and all 4 Abyssal Corruption outcomes without poofing)', () => {
    const baseItem = {
      uid: 'craft_1',
      itemId: 'dragon_shield',
      itemLevel: 10,
      affixes: [
        { affixId: 'flat_armor' as const, tier: 2 as const, value: 5 },
        { affixId: 'fire_resist' as const, tier: 2 as const, value: 10 },
      ],
    };

    // 1. Exalt Slam adds 3rd affix
    const ex = applyExaltSlam(baseItem, () => 0.4);
    expect(ex.ok).toBe(true);
    expect(ex.next.affixes).toHaveLength(3);

    // 2. Chaos Reforge re-rolls affixes while preserving uid
    const ch = applyChaosReforge(ex.next, () => 0.6);
    expect(ch.ok).toBe(true);
    expect(ch.next.uid).toBe('craft_1');
    expect(ch.next.affixes).toHaveLength(3);

    // 3. Abyssal Corruption deterministic outcomes: Implicit (<0.4), S+ Overcharge (<0.65), Lock (<0.85), Brick-Warp (>=0.85)
    const imp = applyAbyssalCorruption(baseItem, () => 0.1);
    expect(imp.ok).toBe(true);
    expect(imp.outcome).toBe('implicit');
    expect(imp.next.corrupted).toBe(true);
    expect(imp.next.corruptedImplicit).toBeDefined();

    const over = applyAbyssalCorruption(baseItem, () => 0.5);
    expect(over.ok).toBe(true);
    expect(over.outcome).toBe('overcharge');
    expect(over.next.affixes.some((a) => a.isSuperTier)).toBe(true);

    const locked = applyAbyssalCorruption(baseItem, () => 0.75);
    expect(locked.ok).toBe(true);
    expect(locked.outcome).toBe('locked');
    expect(locked.next.corrupted).toBe(true);

    const brick = applyAbyssalCorruption(baseItem, () => 0.92);
    expect(brick.ok).toBe(true);
    expect(brick.outcome).toBe('brick_warp');
    expect(brick.next.bricked).toBe(true);
    expect(brick.next.itemId).toBe('dragon_shield'); // Never poofed!

    // Already-corrupted item refuses further Chaos / Exalt / Corruption!
    expect(applyChaosReforge(imp.next).ok).toBe(false);
    expect(applyExaltSlam(imp.next).ok).toBe(false);
    expect(applyAbyssalCorruption(imp.next).ok).toBe(false);
  });

  it('migrates legacy pre-7.0 equipment stacks cleanly into gearStash + Abyssal Dust and seeds veteran orbs', () => {
    const legacyRaw = {
      ...createDefaultDepot(),
      unlockedMaxFloor: 4,
      bestiaryKills: { abyssal_overlord: 1 },
      stash: [
        { itemId: 'health_potion', count: 12 },
        { itemId: 'dragon_shield', count: 5 },
        { itemId: 'abyssal_blade', count: 2 },
        { itemId: 'amulet_of_loss', count: 2 },
      ],
      gearStash: undefined,
      forge: { abyssalDust: 10, bossEmbers: 2, activeImbuements: {}, totalSalvaged: 0 } as never,
    };
    const migrated = sanitizeDepotObject(legacyRaw as never);

    // Supplies stay stacked; distinct gear migrated to 1 instance each (AoL preserves 2); excess copies turned into Dust!
    expect(migrated.stash).toEqual([{ itemId: 'health_potion', count: 12 }]);
    expect(migrated.gearStash.filter((g) => g.itemId === 'dragon_shield')).toHaveLength(1);
    expect(migrated.gearStash.filter((g) => g.itemId === 'abyssal_blade')).toHaveLength(1);
    expect(migrated.gearStash.filter((g) => g.itemId === 'amulet_of_loss')).toHaveLength(2);
    expect(migrated.forge.abyssalDust).toBeGreaterThan(100);
    expect(migrated.forge.chaosOrbs).toBe(3);
    expect(migrated.forge.exaltOrbs).toBe(2);
    expect(migrated.forge.corruptionOrbs).toBe(2);
  });

  it('protects ★ Favorite gear from sell/salvage/bulk cleanup and supports Vorak orb forging & usage', () => {
    let depot = createDefaultDepot();
    depot.gold = 2000;
    depot.forge.abyssalDust = 200;
    depot.forge.bossEmbers = 3;
    const favCommon = rollGearInstance('leather_tunic', 2, () => 0.3, { uid: 'fav_1', favorite: true });
    const junkCommon = rollGearInstance('leather_tunic', 2, () => 0.4, { uid: 'junk_1' });
    const dupSword1 = rollGearInstance('serpent_sword', 8, () => 0.8, { uid: 'sw_1' });
    const dupSword2 = rollGearInstance('serpent_sword', 4, () => 0.2, { uid: 'sw_2' });
    const knightPlate = rollGearInstance('dragon_scale_mail', 6, () => 0.5, { uid: 'kn_1' });
    const sorcRobe = rollGearInstance('arcanist_silk_robe', 8, () => 0.6, { uid: 'sr_1' });
    depot.gearStash = [favCommon, junkCommon, dupSword1, dupSword2, knightPlate, sorcRobe];

    // Starred favorite cannot be sold or salvaged
    expect(sellGearInstance(depot, 'fav_1').ok).toBe(false);
    expect(salvageGearInstance(depot, 'fav_1').ok).toBe(false);

    // Bulk sell Common/Uncommon sells junk_1 but spares fav_1
    const sellRes = bulkSellCommonUncommonGear(depot);
    expect(sellRes.sold).toBe(1);
    depot = sellRes.nextDepot;
    expect(depot.gearStash.some((g) => g.uid === 'fav_1')).toBe(true);
    expect(depot.gearStash.some((g) => g.uid === 'junk_1')).toBe(false);

    // Bulk salvage duplicates keeps the higher-score serpent_sword (sw_1) and salvages sw_2
    const dupRes = bulkSalvageDuplicateGear(depot);
    expect(dupRes.salvaged).toBe(1);
    depot = dupRes.nextDepot;
    expect(depot.gearStash.some((g) => g.uid === 'sw_1')).toBe(true);
    expect(depot.gearStash.some((g) => g.uid === 'sw_2')).toBe(false);

    // Bulk salvage off-class for Sorcerer salvages knight_armor (kn_1)
    const offRes = bulkSalvageOffClassGear(depot, 'sorcerer');
    expect(offRes.salvaged).toBeGreaterThanOrEqual(1);
    depot = offRes.nextDepot;
    expect(depot.gearStash.some((g) => g.uid === 'kn_1')).toBe(false);

    // Unstar works cleanly
    depot = toggleGearFavorite(depot, 'fav_1');
    expect(depot.gearStash.find((g) => g.uid === 'fav_1')?.favorite).toBe(false);

    // Forge Chaos Orb & Exalt Orb and apply onto sw_1
    const fChaos = forgeCraftingOrb(depot, 'chaos_orb');
    expect(fChaos.ok).toBe(true);
    depot = fChaos.nextDepot;
    const fExalt = forgeCraftingOrb(depot, 'exalt_orb');
    expect(fExalt.ok).toBe(true);
    depot = fExalt.nextDepot;

    const slam = useCraftingOrbOnGear(depot, 'sr_1', 'exalt_orb', () => 0.5);
    expect(slam.ok).toBe(true);
    depot = slam.nextDepot;
    expect(depot.gearStash.find((g) => g.uid === 'sr_1')?.affixes.length).toBeGreaterThanOrEqual(2);
    expect(depot.forge.exaltOrbs).toBe(0);
  });

  it('banks rolled GearInstances and earned Crafting Orbs into Depot on extraction', () => {
    const sim = new GameSimulation({ vocationId: 'knight', floorNumber: 4, startingLevel: 16, seed: 999 });
    sim.spawnLootDrop(sim.player.x, sim.player.y, 'dragon_shield', 1, false, { isBoss: true });
    const drop = sim.lootDrops.find((d) => d.itemId === 'dragon_shield');
    expect(drop?.gearInstance).toBeDefined();
    const rolledUid = drop!.gearInstance!.uid;

    // Step 1 frame so auto-pickup collects the rolled drop
    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x + 50,
        aimWorldY: sim.player.y,
        actions: [],
      },
      1 / 60,
    );
    sim.orbsEarned.chaos_orb = 2;
    sim.orbsEarned.corruption_orb = 1;

    const baseDepot = createDefaultDepot();
    const banked = bankRunLootToDepot(
      baseDepot,
      500,
      sim.player.equipment,
      sim.player.backpack,
      sim.getSummary(),
      true,
      {
        equippedInstances: sim.player.equippedInstances,
        gearBackpack: sim.player.gearBackpack,
        orbsEarned: sim.orbsEarned,
      },
    );
    expect(banked.gearStash.some((g) => g.uid === rolledUid)).toBe(true);
    expect(banked.forge.chaosOrbs).toBe(2);
    expect(banked.forge.corruptionOrbs).toBe(1);
    expect(computeGearInstanceBonuses([drop!.gearInstance])).toBeDefined();
  });
});

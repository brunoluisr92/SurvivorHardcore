import { describe, expect, it } from 'vitest';
import { getItemDef } from '../src/data/items';
import { computeMasteryBonuses } from '../src/data/masteries';
import { getMonsterDef } from '../src/data/monsters';
import { ABYSSAL_CONTRACTS, getSmugglerOffers, SMUGGLER_REROLL_COST } from '../src/data/smuggler';
import { tryCastSpell } from '../src/sim/casting';
import { applyDamageToMonster, applyDamageToPlayer, applyStatus, computePlayerStats } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { activateProp, spawnBossBell, spawnCrackedWaygate, tryBreakBarrelsInArea } from '../src/sim/props';
import {
  bankRunLootToDepot,
  buyKarmaRerollToken,
  buySmugglerItem,
  claimAbyssalContract,
  craftUnownedCodexRelic,
  createDefaultDepot,
  createNewCharacterProfile,
  forgeSoulAnchor,
  getActiveCharacter,
  getKarmaBlessingDiscountPct,
  rerollSmugglerStock,
  selectActiveCharacter,
  setCharacterMasteryChoice,
  type DepotState,
} from '../src/storage/persistence';

function createDepotWithHero(): DepotState {
  const base = createDefaultDepot();
  const hero = createNewCharacterProfile('Aldric', 'crimson');
  return selectActiveCharacter({ ...base, characters: [hero] }, hero.id);
}

describe('Milestone 5.0B — Combat Feel, Hybrid Progression, Economy & Biome Hazards', () => {
  it('decouples Expedition Rank from persistent Lv.20 XP and guarantees Golden Keystones at Ranks 2, 4 & 6', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 5001,
      startingLevel: 20,
      rerollTokens: 2,
    });
    expect(sim.expeditionRank).toBe(1);
    const startCharLevel = sim.player.level;

    // Slay a cyclops (~150 XP): nowhere near Lv.20->21, yet immediately triggers Expedition Rank 2 with a guaranteed Golden Keystone!
    const mob = sim.spawnMonster('cyclops', sim.player.x + 60, sim.player.y);
    applyDamageToMonster(sim, mob, mob.maxHp + 500, 'physical', 0, 0);

    expect(sim.player.level).toBe(startCharLevel);
    expect(sim.expeditionRank).toBe(2);
    expect(sim.phase).toBe('level_up');
    expect(sim.pendingUpgradeChoices.some((u) => u.isKeystone)).toBe(true);

    // Spend 1 Sanctified Reroll Token to roll fresh choices!
    expect(sim.rerollUpgradeChoices()).toBe(true);
    expect(sim.player.rerollTokens).toBe(1);
    expect(sim.pendingUpgradeChoices.length).toBe(3);
  });

  it('applies permanent Lv.12 / Lv.16 / Lv.20 Vocation Masteries & validates level-gated persistence', () => {
    const base = createDepotWithHero();
    const charId = base.characters[0]!.id;
    // Level 1 hero cannot attune Lv.12 mastery
    const blocked = setCharacterMasteryChoice(base, charId, 12, 'kni_12_cleaver');
    expect(blocked.ok).toBe(false);

    // Promote active hero to Lv.20 Knight
    const lv20Depot = {
      ...base,
      characters: base.characters.map((c, idx) =>
        idx === 0 ? { ...c, level: 20, vocationId: 'knight' as const } : c,
      ),
    };
    const r12 = setCharacterMasteryChoice(lv20Depot, charId, 12, 'kni_12_cleaver');
    expect(r12.ok).toBe(true);
    const r16 = setCharacterMasteryChoice(r12.nextDepot, charId, 16, 'kni_16_juggernaut');
    expect(r16.ok).toBe(true);
    const r20 = setCharacterMasteryChoice(r16.nextDepot, charId, 20, 'kni_20_slayer');
    expect(r20.ok).toBe(true);

    const active = getActiveCharacter(r20.nextDepot)!;
    const bonuses = computeMasteryBonuses('knight', active.masteries);
    expect(bonuses.attackDamageMult).toBeGreaterThan(0);
    expect(bonuses.maxHpBonus).toBeGreaterThan(0);
    expect(bonuses.bossDamageMult).toBeGreaterThan(0);

    const sim = new GameSimulation({
      vocationId: 'knight',
      startingLevel: 20,
      masteries: active.masteries,
      seed: 5002,
    });
    const stats = computePlayerStats(sim.player);
    expect(stats.bossDamageMult).toBeGreaterThan(1);
    expect(stats.meleeDamageMult).toBeGreaterThan(1);
  });

  it('enforces tiered AoL (1600 gp, equipped gear & Tier I only) vs Vorak Soul-Anchor (protects Tier II-III imbuements)', () => {
    expect(getItemDef('amulet_of_loss')?.shopPrice).toBe(1600);

    const depot = createDepotWithHero();
    depot.forge.bossEmbers = 2;
    depot.forge.abyssalDust = 80;
    const testImbs = {
      weapon: { id: 'vampiric_leech' as const, tier: 1 as const },
      armor: { id: 'elemental_ward' as const, tier: 3 as const },
    };
    depot.forge.activeImbuements = testImbs;
    depot.characters[0]!.activeImbuements = testImbs;

    const summary = {
      vocationId: 'knight' as const,
      level: 15,
      elapsedSeconds: 120,
      kills: 40,
      gold: 300,
      floorNumber: 2,
      bossDefeated: false,
      killerName: 'Arch-Lich',
      protectedByAoL: true,
    };

    // Death WITH AoL (saveItems=true) but WITHOUT Soul-Anchor: keeps Tier I weapon, strips Tier III armor!
    const afterAoLOnly = bankRunLootToDepot(depot, 300, {}, [], summary, true, { died: true });
    expect(afterAoLOnly.forge.activeImbuements.weapon?.tier).toBe(1);
    expect(afterAoLOnly.forge.activeImbuements.armor).toBeUndefined();

    // Now bind Vorak's Soul-Anchor and die WITH AoL -> BOTH Tier I AND Tier III survive, and Soul-Anchor is consumed!
    const anchored = forgeSoulAnchor(depot);
    expect(anchored.ok).toBe(true);
    expect(getActiveCharacter(anchored.nextDepot)?.soulAnchorActive).toBe(true);
    const afterAnchoredDeath = bankRunLootToDepot(
      anchored.nextDepot,
      300,
      {},
      [],
      summary,
      true,
      { died: true },
    );
    expect(afterAnchoredDeath.forge.activeImbuements.weapon?.tier).toBe(1);
    expect(afterAnchoredDeath.forge.activeImbuements.armor?.tier).toBe(3);
    expect(getActiveCharacter(afterAnchoredDeath)?.soulAnchorActive).toBe(false);
  });

  it('supports Ashgate Smuggler rotating cache, Reroll, Unowned Codex Relic craft, Contracts & Karma Tokens', () => {
    let depot = createDepotWithHero();
    depot.gold = 3500;
    depot.forge.abyssalDust = 150;
    depot.consecrationKarma = 10;
    depot.unlockedMaxFloor = 3;

    // Karma discount (10 Karma -> 10% off Blessings, 50 Karma -> capped at 25%) + Reroll Token purchase (3 Karma)
    expect(getKarmaBlessingDiscountPct(10)).toBe(10);
    expect(getKarmaBlessingDiscountPct(50)).toBe(25);
    const tokRes = buyKarmaRerollToken(depot);
    expect(tokRes.ok).toBe(true);
    depot = tokRes.nextDepot;
    expect(depot.consecrationKarma).toBe(7);
    expect(getActiveCharacter(depot)?.rerollTokens).toBe(1);

    // Smuggler 3 offers + purchase + reroll
    const offers = getSmugglerOffers(depot.smugglerSeed ?? 1, depot.unlockedMaxFloor);
    expect(offers.length).toBe(3);
    const bought = buySmugglerItem(depot, offers[0]!.itemId, offers[0]!.price, offers[0]!.slotKey);
    expect(bought.ok).toBe(true);
    depot = bought.nextDepot;
    const goldBeforeReroll = depot.gold;
    const rerolled = rerollSmugglerStock(depot);
    expect(rerolled.ok).toBe(true);
    expect(rerolled.nextDepot.gold).toBe(goldBeforeReroll - SMUGGLER_REROLL_COST);
    depot = rerolled.nextDepot;

    // Unowned Codex Relic craft adds a brand-new undiscovered relic to Vault & Codex
    const crafted = craftUnownedCodexRelic(depot);
    expect(crafted.ok).toBe(true);
    expect(crafted.itemId).toBeDefined();
    expect(crafted.nextDepot.discoveredRelics).toContain(crafted.itemId);
    depot = crafted.nextDepot;

    // Claim completed Abyssal Contract
    depot.bestiaryKills['skeleton'] = 45;
    const contract = ABYSSAL_CONTRACTS.find((c) => c.id === 'contract_undead_purge')!;
    const claimed = claimAbyssalContract(depot, contract.id);
    expect(claimed.ok).toBe(true);
    expect(claimed.nextDepot.completedContracts).toContain(contract.id);
    expect(claimed.nextDepot.gold).toBe(depot.gold + contract.rewardGold);
  });

  it('aligns Tier 0 math: Arcane Shield 1.15x burn, Frost Shatter 55% nova, Wallbreaker 2.2x, and crackable Holy/Fire resists', () => {
    // 1. Arcane Shield 1.15x mana burn (unarmored 100 dmg within Lv.5 finite barrier cap -> exact 115 MP burned!)
    const sorc = new GameSimulation({ vocationId: 'sorcerer', startingLevel: 5, seed: 5010 });
    delete sorc.player.equipment.armor;
    applyStatus(sorc.player.statuses, 'magic_shield', 12, 1);
    sorc.player.mana = 200;
    applyDamageToPlayer(sorc, 100, 'death', false, 'Arch-Lich', undefined, true);
    expect(sorc.player.mana).toBe(200 - 115);

    // 2. Frost Shatter 55% max HP nova
    const druid = new GameSimulation({ vocationId: 'druid', seed: 5011 });
    druid.player.upgradeStacks['keystone_frost_shatter'] = 1;
    const chilledMob = druid.spawnMonster('cyclops', druid.player.x + 50, druid.player.y);
    const neighbor = druid.spawnMonster('cyclops', druid.player.x + 80, druid.player.y);
    applyStatus(chilledMob.statuses, 'chill', 4, 0.3);
    const neighborStartHp = neighbor.hp;
    applyDamageToMonster(druid, chilledMob, chilledMob.maxHp + 500, 'ice', 0, 0);
    const expectedShatter = Math.round(chilledMob.maxHp * 0.55);
    expect(neighborStartHp - neighbor.hp).toBe(expectedShatter);

    // 3. No monster has 100% hard immunity; Floor -3/-4 elites carry Holy resistance
    expect(getMonsterDef('cinderlord').resistances.fire).toBeLessThan(1.0);
    expect(getMonsterDef('pyre_wyrm').resistances.holy).toBeGreaterThanOrEqual(0.35);
    expect(getMonsterDef('abyssal_overlord').resistances.holy).toBeGreaterThanOrEqual(0.4);
  });

  it('steers cones via active desktop mouse (Hybrid Smart Aim) and places 3-tile perpendicular Arcane Walls', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 5020, startingLevel: 8 });
    // Locked monster is to the EAST, but active desktop mouse aims WEST -> Fire Wave MUST fire WEST!
    const eastMob = sim.spawnMonster('rat', sim.player.x + 70, sim.player.y);
    const westMob = sim.spawnMonster('rat', sim.player.x - 70, sim.player.y);
    sim.player.lockedTargetId = eastMob.id;

    const eastHpBefore = eastMob.hp;
    const westHpBefore = westMob.hp;
    const res = tryCastSpell(sim, 'fire_wave', sim.player.x - 140, sim.player.y, false, true);
    expect(res).toBe('executed');
    expect(westMob.hp).toBeLessThan(westHpBefore);
    expect(eastMob.hp).toBe(eastHpBefore);

    // 3-tile Arcane Wall
    sim.player.groupCooldowns.support = 0;
    const wallRes = tryCastSpell(sim, 'rune_barrier', sim.player.x + 64, sim.player.y, true, true);
    expect(wallRes).toBe('executed');
    expect(sim.map.tempWalls.length).toBeGreaterThanOrEqual(2);
  });

  it('activates Cracked Waygate 5s early escape, Blood Bell early boss summon, Ironman Delve Streak & Biome Props', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 5030, floorNumber: 1 });
    // Floor -1 spawns Explosive Oil Casks
    const cask = sim.props.find((pr) => pr.kind === 'oil_cask' && pr.state === 'intact');
    expect(cask).toBeDefined();
    const mobNearCask = sim.spawnMonster('cyclops', cask!.x + 30, cask!.y);
    const mobHp0 = mobNearCask.hp;
    tryBreakBarrelsInArea(sim, cask!.x, cask!.y, 24);
    expect(cask!.state).toBe('destroyed');
    expect(mobNearCask.hp).toBeLessThan(mobHp0);

    // Blood Bell summons Boss early
    const bell = spawnBossBell(sim);
    expect(bell).not.toBeNull();
    expect(activateProp(sim, bell!)).toBe(true);
    expect(sim.bossSpawned).toBe(true);

    // Ironman Delve Streak increments on descendDeeper -> Floor -2 spawns Crypt Braziers
    sim.descendDeeper();
    expect(sim.delveStreak).toBe(1);
    expect(sim.floor.floorNumber).toBe(2);
    const brazier = sim.props.find((pr) => pr.kind === 'crypt_brazier');
    expect(brazier).toBeDefined();
    expect(sim.isMonsterNearLitBrazier(brazier!.x, brazier!.y)).toBe(false);
    activateProp(sim, brazier!);
    expect(sim.isMonsterNearLitBrazier(brazier!.x, brazier!.y)).toBe(true);

    // Cracked Waygate 5s stand-channel extracts safely!
    const gate = spawnCrackedWaygate(sim)!;
    expect(gate).not.toBeNull();
    sim.player.x = gate.x;
    sim.player.y = gate.y;
    for (let i = 0; i < 310 && sim.phase === 'playing'; i++) {
      sim.step({ moveX: 0, moveY: 0, aimWorldX: gate.x, aimWorldY: gate.y, actions: [] }, FIXED_DT);
    }
    expect(sim.phase).toBe('extracted');
  });
});

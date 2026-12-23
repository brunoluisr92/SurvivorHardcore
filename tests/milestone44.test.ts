import { describe, expect, it } from 'vitest';
import {
  computeDuplicateSalvagePlan,
  getBossEmberDropCount,
} from '../src/data/forge';
import { getDailyGauntletSpec } from '../src/data/gauntlet';
import { applyDamageToMonster, computePlayerStats } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import {
  bankRunLootToDepot,
  craftForgeImbuement,
  createDefaultDepot,
  salvageDuplicateEquipment,
  salvageEquipmentFromVault,
} from '../src/storage/persistence';

describe('Milestone 4.4 — 2-Phase Raid Bosses, Arena Telegraphs & Temple Forge Imbuements', () => {
  it('triggers 50% HP Phase II invulnerable roar & 4 Rotating Cross-Inferno Beams on Cinderlord', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 4401, floorNumber: 1, startingLevel: 12 });
    const boss = sim.spawnMonster('cinderlord', sim.player.x + 120, sim.player.y);
    sim.drainEvents();

    // Bring Cinderlord below 50% HP
    applyDamageToMonster(sim, boss, Math.ceil(boss.maxHp * 0.55), 'physical', 0, 0);
    expect(boss.bossPhase).toBe(2);
    expect((boss.phaseInvulnTimer ?? 0)).toBeGreaterThan(0.9);

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'boss_phase2' && e.monsterId === 'cinderlord')).toBe(true);
    expect(events.some((e) => e.type === 'boss_pattern_fired' && e.pattern === 'cross_beams')).toBe(true);

    // 4 Cross-Inferno Beams spawned
    const beams = sim.delayedHazards.filter((h) => h.shape === 'beam');
    expect(beams).toHaveLength(4);

    // Invulnerable during the 1.1s Phase II transition roar!
    const hpBefore = boss.hp;
    const dmg = applyDamageToMonster(sim, boss, 250, 'physical', 0, 0);
    expect(dmg).toBe(0);
    expect(boss.hp).toBe(hpBefore);
  });

  it('spawns distinct signature Phase II patterns for Arch-Lich, Pyre Wyrm & Abyssal Overlord with exact geometry hit checks', () => {
    // 1) Floor -2 Arch-Lich: Expanding Ring-of-Death Donut + 6 Soul Orbs (safe inside <72px!)
    const sim2 = new GameSimulation({ vocationId: 'sorcerer', seed: 4402, floorNumber: 2, startingLevel: 14 });
    const lich = sim2.spawnMonster('arch_lich', sim2.player.x + 10, sim2.player.y);
    sim2.triggerBossPhase2(lich);
    const donut = sim2.delayedHazards.find((h) => h.shape === 'donut');
    expect(donut).toBeDefined();
    // 6 Soul Orbs launch after a fair 0.45s melee windup!
    sim2.monsters = [];
    sim2.player.x = donut!.x;
    sim2.player.y = donut!.y;
    const hpSafe = sim2.player.hp;
    sim2.step({ moveX: 0, moveY: 0, aimWorldX: 0, aimWorldY: 0, actions: [] }, 0.5);
    expect(sim2.projectiles.filter((pr) => pr.owner === 'monster').length).toBe(6);

    // Player standing inside safe inner eye (<72px) takes 0 damage from donut detonation!
    sim2.projectiles = [];
    sim2.step({ moveX: 0, moveY: 0, aimWorldX: 0, aimWorldY: 0, actions: [] }, 1.1);
    expect(sim2.player.hp).toBe(hpSafe);

    // 2) Floor -3 Pyre Wyrm: 5 staggered Magma Meteors that spawn burning magma groundFields on impact
    const sim3 = new GameSimulation({ vocationId: 'paladin', seed: 4403, floorNumber: 3, startingLevel: 16 });
    const wyrm = sim3.spawnMonster('pyre_wyrm', sim3.player.x + 160, sim3.player.y);
    sim3.triggerBossPhase2(wyrm);
    const meteors = sim3.delayedHazards.filter((h) => h.shape === 'circle' && h.spawnMagmaPool);
    expect(meteors).toHaveLength(5);
    sim3.monsters = [];
    sim3.step({ moveX: 0, moveY: 0, aimWorldX: 0, aimWorldY: 0, actions: [] }, 2.0);
    expect(sim3.groundFields.filter((f) => f.owner === 'monster').length).toBeGreaterThanOrEqual(5);

    // 3) Floor -4 Abyssal Overlord: Shrinking Safe-Zone Nova (safe inside <96px) + 4 Twin Hell-Cross Beams
    const sim4 = new GameSimulation({ vocationId: 'druid', seed: 4404, floorNumber: 4, startingLevel: 18 });
    const lord = sim4.spawnMonster('abyssal_overlord', sim4.player.x + 220, sim4.player.y);
    sim4.triggerBossPhase2(lord);
    const nova = sim4.delayedHazards.find((h) => h.shape === 'safe_nova');
    expect(nova).toBeDefined();
    expect(sim4.delayedHazards.filter((h) => h.shape === 'beam')).toHaveLength(4);
    // Standing OUTSIDE safe ring (220px away) gets hit by Safe-Zone Nova!
    sim4.delayedHazards = [nova!];
    sim4.monsters = [];
    const hpBeforeNova = sim4.player.hp;
    sim4.step({ moveX: 0, moveY: 0, aimWorldX: 0, aimWorldY: 0, actions: [] }, 1.8);
    expect(sim4.player.hp).toBeLessThan(hpBeforeNova);
  });

  it('salvages duplicate Vault relics cleanly while keeping 1 copy & protecting Amulet of Loss / consumables', () => {
    let depot = createDefaultDepot();
    depot = {
      ...depot,
      stash: [
        { itemId: 'health_potion', count: 8 },
        { itemId: 'amulet_of_loss', count: 3 },
        { itemId: 'knight_armor', count: 4 }, // 3 duplicates -> 3 * 32 = 96 Dust
        { itemId: 'fire_sword', count: 2 },   // 1 duplicate  -> 1 * 32 = 32 Dust
        { itemId: 'serpent_sword', count: 1 }, // unique copy -> kept!
      ],
    };

    const plan = computeDuplicateSalvagePlan(depot.stash);
    expect(plan.totalItems).toBe(4);
    expect(plan.totalDust).toBeGreaterThan(0);

    const res = salvageDuplicateEquipment(depot);
    expect(res.salvaged).toBe(4);
    expect(res.dustGained).toBe(plan.totalDust);
    expect(res.nextDepot.forge.abyssalDust).toBe(plan.totalDust);
    // Kept 1 of each unique equipment, untouched potions & Amulet of Loss!
    expect(res.nextDepot.stash.find((s) => s.itemId === 'knight_armor')?.count).toBe(1);
    expect(res.nextDepot.stash.find((s) => s.itemId === 'fire_sword')?.count).toBe(1);
    expect(res.nextDepot.stash.find((s) => s.itemId === 'serpent_sword')?.count).toBe(1);
    expect(res.nextDepot.stash.find((s) => s.itemId === 'amulet_of_loss')?.count).toBe(3);
    expect(res.nextDepot.stash.find((s) => s.itemId === 'health_potion')?.count).toBe(8);

    // Individual salvage refuses Amulet of Loss
    const refused = salvageEquipmentFromVault(res.nextDepot, 'amulet_of_loss', 1);
    expect(refused.salvaged).toBe(0);
  });

  it('enforces Tier I/II/III Forge gates, applies Imbuements in normal runs, and strips them in Daily Gauntlet', () => {
    let depot = createDefaultDepot();
    depot = {
      ...depot,
      gold: 5000,
      unlockedMaxFloor: 2,
      forge: { abyssalDust: 300, bossEmbers: 1, activeImbuements: {}, totalSalvaged: 10 },
    };

    // Tier I crafts with Gold + Dust (0 Embers)
    const t1 = craftForgeImbuement(depot, 'vampiric_leech', 1);
    expect(t1.ok).toBe(true);
    depot = t1.nextDepot;

    // Tier II requires 1 Boss Ember -> succeeds
    const t2 = craftForgeImbuement(depot, 'elemental_ward', 2);
    expect(t2.ok).toBe(true);
    expect(t2.nextDepot.forge.bossEmbers).toBe(0);
    depot = t2.nextDepot;

    // Tier III requires Floor -3 unlocked AND 2 Embers -> blocked on Floor -2!
    const t3Blocked = craftForgeImbuement(depot, 'iron_bulwark', 3);
    expect(t3Blocked.ok).toBe(false);

    // Unlock Floor -3 + grant 2 Boss Embers -> Tier III Iron Bulwark succeeds (+1 Shield Target cap!)
    depot = {
      ...depot,
      unlockedMaxFloor: 3,
      forge: { ...depot.forge, bossEmbers: 2 },
    };
    const t3 = craftForgeImbuement(depot, 'iron_bulwark', 3);
    expect(t3.ok).toBe(true);
    depot = t3.nextDepot;

    // Normal run receives all 3 Imbuements!
    const normalSim = new GameSimulation({
      vocationId: 'knight',
      seed: 4410,
      activeImbuements: depot.forge.activeImbuements,
    });
    const normalStats = computePlayerStats(normalSim.player);
    expect(normalStats.hitLifeLeechPct).toBeCloseTo(0.03, 3);
    expect(normalStats.fireResist).toBeGreaterThanOrEqual(0.18);
    expect(normalStats.maxShieldTargets).toBe(3); // Base 2 + Iron Bulwark III (+1)!

    // Daily Sunken Gauntlet strips Forge Imbuements for 100% pure-skill parity!
    const spec = getDailyGauntletSpec('2026-12-23');
    const gauntletSim = new GameSimulation({
      vocationId: spec.vocationId,
      seed: spec.seed,
      activeImbuements: depot.forge.activeImbuements,
      gauntletMeta: {
        dateKey: spec.dateKey,
        seedCode: spec.seedCode,
        title: spec.title,
        isOfficial: true,
        startingFloor: spec.floorNumber,
      },
    });
    expect(Object.keys(gauntletSim.player.activeImbuements ?? {})).toHaveLength(0);
  });

  it('banks Boss Embers, preserves Imbuements on Extraction / Amulet of Loss, and shatters them on unblessed death', () => {
    expect(getBossEmberDropCount(1)).toBe(1);
    expect(getBossEmberDropCount(2)).toBe(1);
    expect(getBossEmberDropCount(3)).toBe(2);
    expect(getBossEmberDropCount(4)).toBe(2);

    const base = {
      ...createDefaultDepot(),
      forge: {
        abyssalDust: 80,
        bossEmbers: 0,
        activeImbuements: {
          weapon: { id: 'critical_precision' as const, tier: 1 as const },
        },
        totalSalvaged: 4,
      },
    };
    const summary = {
      vocationId: 'knight' as const,
      level: 12,
      elapsedSeconds: 185,
      kills: 90,
      gold: 400,
      floorNumber: 1,
      bossDefeated: true,
    };

    // 1) Extracted -> keeps Imbuements + banks Boss Embers!
    const afterExtract = bankRunLootToDepot(base, 400, {}, [], summary, true, {
      died: false,
      bossEmbersEarned: 1,
    });
    expect(afterExtract.forge.bossEmbers).toBe(1);
    expect(afterExtract.forge.activeImbuements.weapon?.id).toBe('critical_precision');

    // 2) Died WITH Amulet of Loss (saveItems = true) -> Imbuements preserved!
    const afterAoL = bankRunLootToDepot(afterExtract, 200, {}, [], summary, true, {
      died: true,
      bossEmbersEarned: 0,
    });
    expect(afterAoL.forge.activeImbuements.weapon?.id).toBe('critical_precision');

    // 3) Died UNPROTECTED (saveItems = false) -> Imbuements SHATTER, while Dust & Embers remain safe in Vault!
    const afterUnblessedDeath = bankRunLootToDepot(afterAoL, 200, {}, [], summary, false, {
      died: true,
      bossEmbersEarned: 1,
    });
    expect(Object.keys(afterUnblessedDeath.forge.activeImbuements)).toHaveLength(0);
    expect(afterUnblessedDeath.forge.abyssalDust).toBe(80);
    expect(afterUnblessedDeath.forge.bossEmbers).toBe(2);
  });
});

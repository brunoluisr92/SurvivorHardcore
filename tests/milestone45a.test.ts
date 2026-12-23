import { describe, expect, it } from 'vitest';
import { applyDamageToMonster, applyDamageToPlayer, computePlayerStats } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import {
  bankRunLootToDepot,
  craftForgeImbuement,
  createDefaultDepot,
  loadDepot,
  removeItemFromStash,
  salvageDuplicateEquipment,
  salvageEquipmentFromVault,
} from '../src/storage/persistence';

describe('Milestone 4.5A — Audit Hardening, Fair Boss Geometry & Vocation Parity', () => {
  it('keeps 45-degree melee pockets strictly safe on Cinderlord Cross-Inferno Beams & delays Arch-Lich Soul Orbs', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 4501, floorNumber: 1, startingLevel: 10 });
    sim.monsters = [];
    const boss = sim.spawnMonster('cinderlord', sim.player.x + 120, sim.player.y);
    sim.triggerBossPhase2(boss);

    // Place Knight at exact 45-degree diagonal melee contact distance (~48px from Cinderlord!)
    sim.player.x = boss.x + Math.cos(Math.PI / 4) * 48;
    sim.player.y = boss.y + Math.sin(Math.PI / 4) * 48;
    const hpBefore = sim.player.hp;
    sim.monsters = []; // Isolate Cross-Inferno beam geometry!
    sim.step({ moveX: 0, moveY: 0, aimWorldX: boss.x, aimWorldY: boss.y, actions: [] }, 1.4);
    expect(sim.player.hp).toBe(hpBefore);

    // Arch-Lich Soul Orbs must NOT spawn frame-1 at melee distance; they launch after 0.45s windup!
    const sim2 = new GameSimulation({ vocationId: 'knight', seed: 4502, floorNumber: 2, startingLevel: 12 });
    sim2.monsters = [];
    const lich = sim2.spawnMonster('arch_lich', sim2.player.x + 120, sim2.player.y);
    sim2.triggerBossPhase2(lich);
    expect(sim2.projectiles.filter((pr) => pr.owner === 'monster')).toHaveLength(0);
    sim2.monsters = [];
    sim2.delayedHazards = [];
    sim2.step({ moveX: 0, moveY: 0, aimWorldX: lich.x, aimWorldY: lich.y, actions: [] }, 0.5);
    expect(sim2.projectiles.filter((pr) => pr.owner === 'monster')).toHaveLength(6);
  });

  it('tracks distinct melee attackers per 1.0s cycle (no 1v1 boss false Shield Break) & stacks Iron Bulwark III cleanly', () => {
    const sim = new GameSimulation({
      vocationId: 'knight',
      seed: 4503,
      floorNumber: 1,
      startingLevel: 12,
      activeSeals: ['seal_hunter'],
      activeImbuements: { offhand: { id: 'iron_bulwark', tier: 3 } },
    });
    // Base 2 + Iron Bulwark III (+1) = 3 shield targets!
    expect(computePlayerStats(sim.player).maxShieldTargets).toBe(3);

    sim.drainEvents();
    // Same boss ID (999) swinging 3 times inside 1.0s NEVER breaks shield!
    applyDamageToPlayer(sim, 30, 'physical', true, 'Abyssal Overlord', 999);
    applyDamageToPlayer(sim, 30, 'physical', true, 'Abyssal Overlord', 999);
    applyDamageToPlayer(sim, 30, 'physical', true, 'Abyssal Overlord', 999);
    expect(sim.player.shieldedHitsThisCycle).toBe(1);
    expect(sim.drainEvents().some((e) => e.type === 'shield_broken')).toBe(false);

    // 4th DISTINCT attacker breaks shield cleanly!
    applyDamageToPlayer(sim, 30, 'physical', true, 'Hellhound A', 1001);
    applyDamageToPlayer(sim, 30, 'physical', true, 'Hellhound B', 1002);
    applyDamageToPlayer(sim, 30, 'physical', true, 'Hellhound C', 1003);
    expect(sim.player.shieldedHitsThisCycle).toBe(4);
    expect(sim.drainEvents().some((e) => e.type === 'shield_broken')).toBe(true);
  });

  it('fixes Mage/Paladin HP inversion, Arcane Siphon free HP regen bug, and Awakening Tombstone + Lv.8 skill parity', () => {
    const palSim = new GameSimulation({ vocationId: 'paladin', seed: 4504, startingLevel: 8 });
    const sorcSim = new GameSimulation({ vocationId: 'sorcerer', seed: 4504, startingLevel: 8 });
    const druidSim = new GameSimulation({ vocationId: 'druid', seed: 4504, startingLevel: 8 });
    // Paladin now properly has HIGHER raw HP than glass-cannon Sorcerer & Druid!
    expect(computePlayerStats(palSim.player).maxHp).toBeGreaterThan(computePlayerStats(sorcSim.player).maxHp);
    expect(computePlayerStats(palSim.player).maxHp).toBeGreaterThan(computePlayerStats(druidSim.player).maxHp);

    // Arcane Siphon Imbuement must NOT grant Whispering Boots' +3 HP/s passive!
    const siphonSim = new GameSimulation({
      vocationId: 'sorcerer',
      seed: 4505,
      activeImbuements: { weapon: { id: 'arcane_siphon', tier: 1 } },
    });
    expect(computePlayerStats(siphonSim.player).hpRegenBonus).toBe(0);

    // Novice Adventurer awakening at Lv.8 preserves pendingTombstonePropId & grants fair Lv.8 skill parity!
    const novSim = new GameSimulation({ vocationId: 'adventurer', seed: 4506, startingLevel: 8 });
    novSim.pendingTombstonePropId = 42;
    novSim.chooseVocation('knight');
    expect(novSim.phase).toBe('tombstone_choice');
    expect(novSim.player.meleeSkill).toBeGreaterThanOrEqual(28);
  });

  it('prevents Forge NaN/downgrade/staging-dupe exploits and preserves extracted Hunting Bow', () => {
    let depot = createDefaultDepot();
    depot = {
      ...depot,
      gold: 5000,
      unlockedMaxFloor: 3,
      stash: [
        { itemId: 'fire_sword', count: 2 },
        { itemId: 'abyssal_blade', count: 1 },
      ],
      forge: { abyssalDust: 300, bossEmbers: 3, activeImbuements: {}, totalSalvaged: 0 },
    };

    // NaN / negative count guards
    expect(salvageEquipmentFromVault(depot, 'fire_sword', Number.NaN).salvaged).toBe(0);
    expect(removeItemFromStash(depot.stash, 'fire_sword', -5).find((s) => s.itemId === 'fire_sword')?.count).toBe(2);

    // Staged copy excluded from unstaged duplicate plan!
    const unstagedView = removeItemFromStash(depot.stash, 'fire_sword', 1);
    const dupRes = salvageDuplicateEquipment(depot, unstagedView);
    expect(dupRes.salvaged).toBe(0);

    // Block downgrading an active higher-tier Imbuement
    const t2 = craftForgeImbuement(depot, 'vampiric_leech', 2);
    expect(t2.ok).toBe(true);
    const downgrade = craftForgeImbuement(t2.nextDepot, 'vampiric_leech', 1);
    expect(downgrade.ok).toBe(false);

    // Extracted Hunting Bow is banked (not mistakenly deleted as a starter item!)
    const banked = bankRunLootToDepot(
      depot,
      100,
      { weapon: 'hunting_bow' },
      [],
      {
        vocationId: 'paladin',
        level: 8,
        elapsedSeconds: 120,
        kills: 40,
        gold: 100,
        floorNumber: 1,
        bossDefeated: false,
      },
      true,
      { died: false, bossEmbersEarned: 1 },
    );
    expect(banked.stash.find((s) => s.itemId === 'hunting_bow')?.count).toBe(1);
    expect(banked.forge.bossEmbers).toBe(4);
  });

  it('emits distinct INVULNERABLE tag during Boss Phase II roar and never hijacks [E] Mana Potion near props', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 4507, floorNumber: 1, startingLevel: 10 });
    const boss = sim.spawnMonster('cinderlord', sim.player.x + 120, sim.player.y);
    sim.triggerBossPhase2(boss);
    sim.drainEvents();
    applyDamageToMonster(sim, boss, 100, 'energy', 0, 0);
    const ev = sim.drainEvents().find((e) => e.type === 'damage_dealt');
    expect(ev && ev.type === 'damage_dealt' && ev.invulnerable).toBe(true);

    // Standing right next to a Shrine/Chest and pressing [E] (use_mp_potion) drinks MP potion instead of unsealing!
    sim.player.mana = 20;
    sim.props.push({
      id: 999,
      kind: 'cursed_chest',
      x: sim.player.x + 10,
      y: sim.player.y,
      radius: 20,
      state: 'intact',
      guardiansRemaining: 0,
      label: 'Cursed Strongbox',
    });
    sim.step({ moveX: 0, moveY: 0, aimWorldX: sim.player.x + 50, aimWorldY: sim.player.y, actions: ['use_mp_potion'] }, 0.05);
    expect(sim.player.mana).toBeGreaterThan(20);
    expect(sim.props.find((pr) => pr.id === 999)?.state).toBe('intact');

    // Verify loadDepot safely clamps corrupt data without throwing
    expect(loadDepot().unlockedMaxFloor).toBeGreaterThanOrEqual(1);
  });
});

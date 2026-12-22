import { describe, expect, it } from 'vitest';
import {
  getBestiaryDamageMult,
  getBestiaryRareLootMult,
  getBestiaryTier,
  SANCTUARY_TITLES,
} from '../src/data/bestiary';
import { LocalSanctuaryTransport } from '../src/sanctuary/sanctuaryTransport';
import { applyDamageToMonster } from '../src/sim/combat';
import { GameSimulation } from '../src/sim/engine';
import { bankRunLootToDepot, createDefaultDepot } from '../src/storage/persistence';

describe('Milestone 2.3 — Bestiary Charms, Relic Codex & Sanctuary Titles', () => {
  it('computes 3-tier Bestiary Mastery thresholds, damage charms, and rare loot boosts', () => {
    // Tier 1 monster (Rat): 10 / 35 / 85
    expect(getBestiaryTier('rat', 0)).toBe(0);
    expect(getBestiaryTier('rat', 10)).toBe(1);
    expect(getBestiaryDamageMult('rat', 10)).toBe(1.0);
    expect(getBestiaryTier('rat', 35)).toBe(2);
    expect(getBestiaryDamageMult('rat', 35)).toBe(1.05);
    expect(getBestiaryTier('rat', 85)).toBe(3);
    expect(getBestiaryDamageMult('rat', 85)).toBe(1.1);
    expect(getBestiaryRareLootMult('rat', 85)).toBe(1.15);

    // Boss (Cinderlord): 1 / 2 / 4
    expect(getBestiaryTier('cinderlord', 1)).toBe(1);
    expect(getBestiaryTier('cinderlord', 2)).toBe(2);
    expect(getBestiaryTier('cinderlord', 4)).toBe(3);
  });

  it('applies permanent +10% Tier III Bestiary Charm damage live in combat', () => {
    const simZero = new GameSimulation({ vocationId: 'knight', seed: 401, bestiaryKills: {} });
    const simMaster = new GameSimulation({
      vocationId: 'knight',
      seed: 401,
      bestiaryKills: { skeleton: 100 },
    });

    const m0 = simZero.spawnMonster('skeleton', simZero.player.x + 60, simZero.player.y);
    const m3 = simMaster.spawnMonster('skeleton', simMaster.player.x + 60, simMaster.player.y);

    const dmgZero = applyDamageToMonster(simZero, m0, 100, 'physical', 0, 0);
    const dmgMaster = applyDamageToMonster(simMaster, m3, 100, 'physical', 0, 0);
    expect(dmgZero).toBe(100);
    expect(dmgMaster).toBe(110);
  });

  it('persists runBestiaryKills & discoveredRelics permanently even on Hardcore death and unlocks Titles', () => {
    const base = createDefaultDepot();
    const afterDeath = bankRunLootToDepot(
      base,
      150,
      { weapon: 'abyssal_blade' },
      [],
      {
        vocationId: 'knight',
        level: 8,
        elapsedSeconds: 185,
        kills: 20,
        gold: 150,
        floorNumber: 2,
        bossDefeated: true,
        killerName: 'Vampire',
      },
      false,
      {
        died: true,
        runBestiaryKills: { arch_lich: 1, vampire: 12 },
        runDiscoveredRelics: ['vampire_shield'],
      },
    );

    expect(afterDeath.bestiaryKills['arch_lich']).toBe(1);
    expect(afterDeath.bestiaryKills['vampire']).toBe(12);
    expect(afterDeath.discoveredRelics).toContain('vampire_shield');
    expect(afterDeath.discoveredRelics).toContain('abyssal_blade');

    const lichbane = SANCTUARY_TITLES.find((t) => t.id === 'Lichbane')!;
    expect(
      lichbane.isUnlocked({
        bestiaryKills: afterDeath.bestiaryKills,
        discoveredRelics: afterDeath.discoveredRelics,
        promotedVocations: afterDeath.promotedVocations,
        unlockedMaxFloor: afterDeath.unlockedMaxFloor,
      }),
    ).toBe(true);
  });

  it('routes "bestiary" Sanctuary chat command cleanly to the Bestiary Tome drawer', () => {
    const t = new LocalSanctuaryTransport([]);
    expect(t.sendPlayerChat('Bruno', 'bestiary').openStation).toBe('bestiary');
  });
});

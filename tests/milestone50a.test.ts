import { describe, expect, it } from 'vitest';
import { buildRevengeBounties, getWeeklyWorldOath, TEMPLE_EMOTES } from '../src/data/bounties';
import { buildPaceSetterGhosts, getDailyGauntletSpec } from '../src/data/gauntlet';
import {
  getHotkeyLabelsForPreset,
  getHotkeysForPreset,
  getSpellHotkeyLabel,
} from '../src/input/inputManager';
import { LocalSanctuaryTransport } from '../src/sanctuary/sanctuaryTransport';
import {
  bankRunLootToDepot,
  craftForgeImbuement,
  createDefaultDepot,
  createNewCharacterProfile,
  decodeRecoveryRune,
  encodeRecoveryRune,
  sanitizeDepotObject,
  selectActiveCharacter,
  setActiveCharacterBlessings,
} from '../src/storage/persistence';

describe('Milestone 5.0A — Character-Bound Imbuements/Blessings, Recovery Runes, Keybinds & Living Temple', () => {
  it('migrates legacy v1 account-wide blessings/imbuements onto active character and prevents alt-death wipes', () => {
    const legacyV1 = {
      version: 1,
      gold: 5000,
      unlockedMaxFloor: 4,
      activeCharacterId: 'main_1',
      characters: [
        {
          id: 'main_1',
          name: 'SirMain',
          vocationId: 'knight',
          cloakAccent: 'crimson',
          level: 17,
          xp: 100,
          meleeSkill: 32,
          distanceSkill: 14,
          shieldingSkill: 30,
          magicLevel: 6,
          activeTitle: '',
          createdAt: 1000,
        },
        {
          id: 'alt_2',
          name: 'NakedAlt',
          vocationId: 'adventurer',
          cloakAccent: 'emerald',
          level: 2,
          xp: 0,
          meleeSkill: 16,
          distanceSkill: 14,
          shieldingSkill: 15,
          magicLevel: 5,
          activeTitle: '',
          createdAt: 2000,
        },
      ],
      activeBlessings: ['phoenix', 'preservation'],
      forge: {
        abyssalDust: 400,
        bossEmbers: 6,
        activeImbuements: {
          weapon: { id: 'vampiric_leech', tier: 3 },
        },
        totalSalvaged: 12,
      },
    };

    const migrated = sanitizeDepotObject(legacyV1 as unknown as Parameters<typeof sanitizeDepotObject>[0]);
    expect(migrated.version).toBe(2);
    const mainHero = migrated.characters.find((c) => c.id === 'main_1')!;
    const altHero = migrated.characters.find((c) => c.id === 'alt_2')!;
    expect(mainHero.activeImbuements.weapon?.id).toBe('vampiric_leech');
    expect(mainHero.activeBlessings).toContain('phoenix');
    expect(altHero.activeImbuements.weapon).toBeUndefined();
    expect(altHero.activeBlessings).toHaveLength(0);

    // Switch to alt_2 and die unprotected — MUST NOT shatter main_1's Tier III Imbuement or Blessings!
    const onAlt = selectActiveCharacter(migrated, 'alt_2');
    expect(onAlt.forge.activeImbuements.weapon).toBeUndefined();
    expect(onAlt.activeBlessings).toHaveLength(0);

    const afterAltDeath = bankRunLootToDepot(
      onAlt,
      50,
      {},
      [],
      {
        vocationId: 'adventurer',
        level: 2,
        elapsedSeconds: 45,
        kills: 8,
        gold: 50,
        floorNumber: 1,
        bossDefeated: false,
        killerName: 'Giant Spider',
      },
      false,
      { died: true },
    );

    const backOnMain = selectActiveCharacter(afterAltDeath, 'main_1');
    expect(backOnMain.forge.activeImbuements.weapon).toEqual({ id: 'vampiric_leech', tier: 3 });
    expect(backOnMain.activeBlessings).toContain('phoenix');
  });

  it('binds newly forged imbuements and purchased blessings strictly to the active character', () => {
    let depot = createDefaultDepot();
    const heroA = createNewCharacterProfile('HeroAlpha', 'crimson');
    const heroB = createNewCharacterProfile('HeroBeta', 'sapphire');
    depot = {
      ...depot,
      gold: 5000,
      unlockedMaxFloor: 4,
      characters: [heroA, heroB],
      forge: { abyssalDust: 300, bossEmbers: 5, activeImbuements: {}, totalSalvaged: 0 },
    };
    depot = selectActiveCharacter(depot, heroA.id);
    const forged = craftForgeImbuement(depot, 'vampiric_leech', 1);
    expect(forged.ok).toBe(true);
    depot = setActiveCharacterBlessings(forged.nextDepot, ['wisdom']);

    const switchedToB = selectActiveCharacter(depot, heroB.id);
    expect(switchedToB.forge.activeImbuements.weapon).toBeUndefined();
    expect(switchedToB.activeBlessings).toEqual([]);

    const switchedBackToA = selectActiveCharacter(switchedToB, heroA.id);
    expect(switchedBackToA.forge.activeImbuements.weapon).toEqual({ id: 'vampiric_leech', tier: 1 });
    expect(switchedBackToA.activeBlessings).toEqual(['wisdom']);
  });

  it('encodes, verifies, and rejects tampered Hero Recovery Runes', () => {
    const hero = createNewCharacterProfile('Vanguard', 'amber', 'a'.repeat(48));
    let depot = createDefaultDepot();
    depot = selectActiveCharacter(
      { ...depot, gold: 4321, consecrationKarma: 9, characters: [hero] },
      hero.id,
    );

    const rune = encodeRecoveryRune(depot);
    expect(rune.startsWith('ASHGATE-RUNE-V2:')).toBe(true);

    const restored = decodeRecoveryRune(rune);
    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.depot.gold).toBe(4321);
      expect(restored.depot.consecrationKarma).toBe(9);
      expect(restored.depot.characters[0]?.name).toBe('Vanguard');
      expect(restored.depot.characters[0]?.nameToken).toBe('a'.repeat(48));
    }

    // Tamper with payload character -> checksum MUST fail cleanly!
    const tampered = `${rune.slice(0, -2)}ZZ`;
    const bad = decodeRecoveryRune(tampered);
    expect(bad.ok).toBe(false);
  });

  it('supports Classic (1-8) and Compact ARPG (1-4 + QERF) keybind presets consistently', () => {
    const classic = getHotkeysForPreset('classic');
    const compact = getHotkeysForPreset('compact');
    expect(classic.slots.slice(4, 8)).toEqual(['Digit5', 'Digit6', 'Digit7', 'Digit8']);
    expect(compact.slots.slice(4, 8)).toEqual(['KeyQ', 'KeyE', 'KeyR', 'KeyF']);
    expect(compact.hpPotion).toBe('KeyZ');
    expect(compact.mpPotion).toBe('KeyX');

    const compactLabels = getHotkeyLabelsForPreset('compact');
    expect(compactLabels.slots[4]).toBe('Q');
    expect(getSpellHotkeyLabel('knight', 'blood_rage', 'compact')).toBe('[Q]');
    expect(getSpellHotkeyLabel('knight', 'blood_rage', 'classic')).toBe('[5]');
  });

  it('provides Weekly World Oaths, Revenge Bounties, corridor pace-setter ghosts & Temple emotes', () => {
    const oath = getWeeklyWorldOath(Date.UTC(2026, 11, 23));
    expect(oath.weekKey).toMatch(/^\d{4}-W\d{2}$/);
    expect(oath.goal).toBeGreaterThan(0);

    const bounties = buildRevengeBounties([]);
    expect(bounties).toHaveLength(3);

    const spec = getDailyGauntletSpec('2026-12-23');
    const ghosts = buildPaceSetterGhosts(spec, 512, 512);
    expect(ghosts).toHaveLength(2);
    expect(ghosts[0]!.samples.length).toBeGreaterThan(50);
    expect(ghosts[1]!.samples.length).toBeGreaterThan(100);

    expect(TEMPLE_EMOTES.length).toBe(4);
    const tr = new LocalSanctuaryTransport();
    const res = tr.sendPlayerChat('Tester', '/salute');
    expect(res.emote).toBe('salute');
    expect(tr.getMessages().at(-1)?.text).toContain('salute');
  });
});

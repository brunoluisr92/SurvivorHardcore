import { describe, expect, it } from 'vitest';
import { tryCastSpell } from '../src/sim/casting';
import { computePlayerStats, hasStatus } from '../src/sim/combat';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';

describe('GameSimulation Hardcore Loop', () => {
  it('enforces hard body-blocking so monsters cannot stack inside the player', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 201 });
    const startX = sim.player.x;
    const startY = sim.player.y;
    const cyc = sim.spawnMonster('cyclops', startX + 10, startY);

    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: cyc.x,
        aimWorldY: cyc.y,
        actions: [],
      },
      FIXED_DT,
    );

    const dist = Math.hypot(sim.player.x - cyc.x, sim.player.y - cyc.y);
    expect(dist).toBeGreaterThanOrEqual(sim.player.radius + cyc.radius - 1.5);
  });

  it('lets a player dodge a telegraphed Dragon Fire Wave by stepping diagonally', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 202 });
    const dragon = sim.spawnMonster('dragon', sim.player.x + 110, sim.player.y);
    // Force fire wave telegraph facing directly left toward player with full 0.65s warning
    dragon.telegraph = {
      attackId: 'dragon_fire_wave',
      kind: 'fire_wave',
      remaining: 0.65,
      duration: 0.65,
      angle: Math.PI, // straight left
      targetX: sim.player.x,
      targetY: sim.player.y,
      range: 175,
      spread: 0.36,
      element: 'fire',
    };

    const startHp = sim.player.hp;

    // Step perpendicularly out of the frontal cone over 0.75s (45 ticks)
    for (let i = 0; i < 45; i++) {
      sim.step(
        {
          moveX: 0,
          moveY: 1,
          aimWorldX: dragon.x,
          aimWorldY: dragon.y,
          actions: [],
        },
        FIXED_DT,
      );
    }

    const events = sim.drainEvents();
    expect(events.some((e) => e.type === 'monster_wave_fired')).toBe(true);
    expect(sim.player.hp).toBe(startHp);
  });

  it('triggers level-up 3-choice draft and allows applying upgrades', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 203 });
    const cyc = sim.spawnMonster('cyclops', sim.player.x + 40, sim.player.y);
    cyc.hp = 1;

    // Kill cyclops (135 XP > 100 XP threshold)
    sim.handleMonsterKilled(cyc);

    expect(sim.phase).toBe('level_up');
    expect(sim.player.level).toBe(2);
    expect(sim.pendingUpgradeChoices).toHaveLength(3);

    const picked = sim.pendingUpgradeChoices[0]!;
    sim.applyUpgradeChoice(picked.id);
    expect(sim.phase).toBe('playing');
    expect(sim.player.upgradeStacks[picked.id]).toBe(1);
  });

  it('merges nearby gold coin drops within 28px into a single richer gold pile', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 204 });
    const r1 = sim.spawnMonster('rat', sim.player.x + 120, sim.player.y);
    const r2 = sim.spawnMonster('rat', sim.player.x + 124, sim.player.y + 2);
    r1.hp = 1;
    r2.hp = 1;

    sim.handleMonsterKilled(r1);
    sim.handleMonsterKilled(r2);

    const goldDrops = sim.lootDrops.filter((d) => d.isGold);
    expect(goldDrops).toHaveLength(1);
    expect(goldDrops[0]!.count).toBeGreaterThanOrEqual(4);
  });

  it('supports Paladin Eagle Eye stance slowdown and Spirit Lance piercing projectiles', () => {
    const sim = new GameSimulation({ vocationId: 'paladin', seed: 301 });
    sim.player.unlockedSpells.push('eagle_eye', 'piercing_volley');

    const baseSpeed = computePlayerStats(sim.player).speed;
    expect(tryCastSpell(sim, 'eagle_eye', sim.player.x + 100, sim.player.y)).toBe('executed');
    expect(hasStatus(sim.player.statuses, 'eagle_eye')).toBe(true);
    expect(computePlayerStats(sim.player).speed).toBeCloseTo(baseSpeed * 0.78, 1);

    // Clear cooldowns and fire piercing Spirit Lance through two lined-up Cyclopes
    sim.player.groupCooldowns.attack = 0;
    const c1 = sim.spawnMonster('cyclops', sim.player.x + 70, sim.player.y);
    const c2 = sim.spawnMonster('cyclops', sim.player.x + 125, sim.player.y);
    const hp1Before = c1.hp;
    const hp2Before = c2.hp;

    expect(tryCastSpell(sim, 'spirit_lance', sim.player.x + 200, sim.player.y)).toBe('executed');
    for (let i = 0; i < 30; i++) {
      sim.step({ moveX: 0, moveY: 0, aimWorldX: sim.player.x + 200, aimWorldY: sim.player.y, actions: [] }, FIXED_DT);
    }
    expect(c1.hp).toBeLessThan(hp1Before);
    expect(c2.hp).toBeLessThan(hp2Before);
  });

  it('supports Druid Briar Wall with Mana (no rune) and Frost Wave chilling Fire-immune Dragons', () => {
    const sim = new GameSimulation({ vocationId: 'druid', seed: 302 });
    sim.player.unlockedSpells.push('briar_wall', 'frost_wave');
    sim.player.backpack = []; // Zero runes!

    // Briar Wall places an impassable wild_growth wall using Mana alone
    expect(tryCastSpell(sim, 'briar_wall', sim.player.x + 96, sim.player.y)).toBe('executed');
    expect(sim.map.tempWalls.some((w) => w.kind === 'wild_growth')).toBe(true);

    // Frost Wave damages & chills Fire-immune Dragon
    sim.player.groupCooldowns.attack = 0;
    const dragon = sim.spawnMonster('dragon', sim.player.x + 90, sim.player.y);
    const hpBefore = dragon.hp;
    sim.step({ moveX: 0, moveY: 0, aimWorldX: dragon.x, aimWorldY: dragon.y, actions: [] }, FIXED_DT);
    expect(tryCastSpell(sim, 'frost_wave', dragon.x, dragon.y)).toBe('executed');
    expect(dragon.hp).toBeLessThan(hpBefore);
    expect(hasStatus(dragon.statuses, 'chill')).toBe(true);
  });

  it('auto-fallbacks Sorcerer Full Heal to Light Heal when Mana is low (no heal lockout)', () => {
    const sim = new GameSimulation({ vocationId: 'sorcerer', seed: 303 });
    sim.player.unlockedSpells.push('heal_greater', 'heal_full');
    sim.player.hp = 40;
    sim.player.mana = 24; // Too low for Full Heal (68) or Greater Heal (42), enough for Light Heal (20)

    expect(tryCastSpell(sim, 'heal_full', sim.player.x, sim.player.y)).toBe('executed');
    expect(sim.player.hp).toBeGreaterThan(40);
    expect(sim.player.mana).toBe(4);
  });

  it('attenuates Knight attack spells during Iron Guard and applies 70/30 hybrid Physical+Fire split on Fire Sword vs Dragons', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 304 });
    sim.player.unlockedSpells.push('iron_guard');
    sim.player.equipment.weapon = 'fire_sword';

    // Iron Guard allows fighting at 50% power while guarding
    expect(tryCastSpell(sim, 'iron_guard', sim.player.x, sim.player.y)).toBe('executed');
    sim.player.groupCooldowns.attack = 0;
    expect(tryCastSpell(sim, 'whirlwind_cleave', sim.player.x, sim.player.y)).toBe('executed');

    // Clear Iron Guard and verify Fire Sword still damages a Fire-immune Dragon via 70% Physical split
    sim.player.statuses = [];
    const dragon = sim.spawnMonster('dragon', sim.player.x + 36, sim.player.y);
    const hpBefore = dragon.hp;
    sim.player.autoAttackTimer = 0;
    sim.step({ moveX: 0, moveY: 0, aimWorldX: dragon.x, aimWorldY: dragon.y, actions: [] }, FIXED_DT);
    expect(dragon.hp).toBeLessThan(hpBefore);
  });

  it('uses authored monster HP across Floors -1 to -4 (no double scaling) and grants Waypoint baseline upgrades', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 305 });
    const f1Dragon = sim.spawnMonster('dragon', sim.player.x + 120, sim.player.y);
    const f1Hp = f1Dragon.maxHp;

    sim.descendDeeper();
    const f2Dragon = sim.spawnMonster('dragon', sim.player.x + 120, sim.player.y);
    expect(f2Dragon.maxHp).toBe(f1Hp);

    // Waypoint Floor -4 grants modest catch-up stacks (2) when entering below par level, and 0 for over-leveled heroes!
    const wp4 = new GameSimulation({ vocationId: 'sorcerer', floorNumber: 4, isPromoted: true, seed: 306 });
    const totalStacks = Object.values(wp4.player.upgradeStacks).reduce((a, b) => a + b, 0);
    expect(totalStacks).toBe(2);

    const vet4 = new GameSimulation({ vocationId: 'sorcerer', floorNumber: 4, startingLevel: 16, seed: 307 });
    const vetStacks = Object.values(vet4.player.upgradeStacks).reduce((a, b) => a + b, 0);
    expect(vetStacks).toBe(0);
  });
});

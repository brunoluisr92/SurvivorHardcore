import { describe, expect, it } from 'vitest';
import {
  buildPaceSetterGhosts,
  computeGauntletScore,
  getDailyGauntletSpec,
  getGauntletTierForScore,
} from '../src/data/gauntlet';
import { FIXED_DT, GameSimulation } from '../src/sim/engine';
import { GhostRecorder, sampleGhostPose } from '../src/sim/ghosts';
import {
  createDefaultDepot,
  hasActiveGauntletCrown,
  recordDailyGauntletResult,
} from '../src/storage/persistence';

describe('Milestone 4.3 — Daily Seeded Sunken Gauntlet', () => {
  it('generates identical deterministic daily specs for the same UTC date and rotates vocations across days', () => {
    const a1 = getDailyGauntletSpec('2026-12-22');
    const a2 = getDailyGauntletSpec('2026-12-22');
    expect(a1.seed).toBe(a2.seed);
    expect(a1.seedCode).toBe(a2.seedCode);
    expect(a1.vocationId).toBe(a2.vocationId);
    expect(a1.activeSeals).toEqual(a2.activeSeals);
    expect(a1.startingLevel).toBe(10);

    const fourDays = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'].map(
      (d) => getDailyGauntletSpec(d).vocationId,
    );
    expect(new Set(fourDays).size).toBe(4);
  });

  it('computes Gauntlet scores and Bronze / Silver / Gold tiers accurately', () => {
    const low = computeGauntletScore({
      kills: 20,
      gold: 100,
      floorNumber: 1,
      startingFloor: 1,
      bossDefeated: false,
      extracted: false,
      elapsedSeconds: 80,
    });
    expect(getGauntletTierForScore(low)).toBe('none');

    const bronze = computeGauntletScore({
      kills: 50,
      gold: 200,
      floorNumber: 1,
      startingFloor: 1,
      bossDefeated: false,
      extracted: false,
      elapsedSeconds: 120,
    });
    expect(getGauntletTierForScore(bronze)).toBe('bronze');

    const gold = computeGauntletScore({
      kills: 70,
      gold: 400,
      floorNumber: 1,
      startingFloor: 1,
      bossDefeated: true,
      extracted: true,
      elapsedSeconds: 150,
    });
    expect(gold).toBeGreaterThanOrEqual(4500);
    expect(getGauntletTierForScore(gold)).toBe('gold');
  });

  it('records 4 Hz Ghost trails, interpolates playback poses, and switches to death marker on fall', () => {
    const rec = new GhostRecorder();
    rec.recordStep(0.25, 0, 100, 100, 'right', 1);
    rec.recordStep(0.25, 0.25, 140, 100, 'right', 1);
    rec.recordStep(0.25, 0.5, 180, 140, 'down', 1);

    const trail = rec.buildTrail({
      id: 'g1',
      heroName: 'Testx',
      vocationId: 'knight',
      score: 2100,
      tier: 'bronze',
      diedAt: { x: 180, y: 140, floor: 1, killerName: 'Cyclops', t: 0.5 },
    });

    const mid = sampleGhostPose(trail, 0.125, 1);
    expect(mid.visible).toBe(true);
    expect(mid.hasFallen).toBe(false);
    expect(mid.x).toBeCloseTo(120, 0);

    const fallen = sampleGhostPose(trail, 0.6, 1);
    expect(fallen.visible).toBe(true);
    expect(fallen.hasFallen).toBe(true);
    expect(fallen.x).toBe(180);
  });

  it('auto-populates deterministic Pace-Setter Ghosts in solo Gauntlet runs and records live Ghost trail', () => {
    const spec = getDailyGauntletSpec('2026-12-22');
    const sim = new GameSimulation({
      vocationId: spec.vocationId,
      seed: spec.seed,
      floorNumber: spec.floorNumber,
      startingLevel: spec.startingLevel,
      carriedEquipment: spec.presetEquipment,
      carriedBackpack: spec.presetBackpack,
      activeSeals: spec.activeSeals,
      gauntletMeta: {
        dateKey: spec.dateKey,
        seedCode: spec.seedCode,
        title: spec.title,
        isOfficial: true,
        startingFloor: spec.floorNumber,
      },
    });
    expect(sim.hauntedGhosts.length).toBe(2);
    const pace = buildPaceSetterGhosts(spec, 500, 500);
    expect(pace[0]?.samples.length).toBeGreaterThan(20);

    for (let i = 0; i < 30; i++) {
      sim.step({ moveX: 1, moveY: 0, aimWorldX: sim.player.x + 40, aimWorldY: sim.player.y, actions: [] }, FIXED_DT);
    }
    const recorded = sim.buildRecordedGhost('Testx');
    expect(recorded.samples.length).toBeGreaterThanOrEqual(2);
  });

  it('awards 1x/day Official Vault Gold Bounty, increments Daily Streak, grants 24h Champion Crown, and keeps Practice runs non-destructive', () => {
    let depot = createDefaultDepot();
    const startGold = depot.gold;
    const now = Date.UTC(2026, 11, 22, 12, 0, 0);

    // Day 1 Official Gold Tier run -> +650 gp, streak 1, 24h Crown active!
    const r1 = recordDailyGauntletResult(depot, {
      dateKey: '2026-12-22',
      isOfficial: true,
      score: 4900,
      tier: 'gold',
      nowMs: now,
    });
    depot = r1.nextDepot;
    expect(r1.bountyAwarded).toBe(650);
    expect(r1.earnedCrown).toBe(true);
    expect(depot.gold).toBe(startGold + 650);
    expect(depot.dailyGauntlet.streak).toBe(1);
    expect(hasActiveGauntletCrown(depot, now + 1000)).toBe(true);
    expect(hasActiveGauntletCrown(depot, now + 25 * 3600 * 1000)).toBe(false);

    // Same-day Practice run -> 0 duplicate bounty, officialScore preserved, bestTodayScore updated!
    const rPractice = recordDailyGauntletResult(depot, {
      dateKey: '2026-12-22',
      isOfficial: false,
      score: 5400,
      tier: 'gold',
      nowMs: now + 60_000,
    });
    depot = rPractice.nextDepot;
    expect(rPractice.bountyAwarded).toBe(0);
    expect(depot.dailyGauntlet.officialScore).toBe(4900);
    expect(depot.dailyGauntlet.bestTodayScore).toBe(5400);

    // Next UTC day consecutive official run -> Streak increments to 2!
    const r2 = recordDailyGauntletResult(depot, {
      dateKey: '2026-12-23',
      isOfficial: true,
      score: 1500,
      tier: 'bronze',
      nowMs: now + 24 * 3600 * 1000,
    });
    expect(r2.bountyAwarded).toBe(150);
    expect(r2.nextDepot.dailyGauntlet.streak).toBe(2);
  });
});

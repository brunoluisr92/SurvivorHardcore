import { describe, expect, it } from 'vitest';
import { getDailyGauntletSpec } from '../src/data/gauntlet';
import { getItemDef } from '../src/data/items';
import { InputManager } from '../src/input/inputManager';
import { SANCTUARY_STATIONS } from '../src/sanctuary/sanctuaryRenderer';
import { LocalSanctuaryTransport } from '../src/sanctuary/sanctuaryTransport';
import { GameSimulation } from '../src/sim/engine';
import { TILE_WALL } from '../src/sim/mapGrid';
import { buildHudSnapshot } from '../src/ui/hudSnapshot';
import { formatRunDuration, sanitizeCardText } from '../src/ui/runCardExporter';

describe('Milestone 4.5B — Responsive UX, Zero-Mouse Ergonomics, Walkable Stations & Polish', () => {
  it('expires idle mouse cursor after 2500ms so keyboard-only laptop players get smart wall auto-aim', () => {
    const input = new InputManager();
    const screenToWorld = (sx: number, sy: number) => ({ x: sx + 500, y: sy + 500 });
    const fallback = { x: 100, y: 100 };

    // Before any mouse move -> uses fallback (player center)
    const f0 = input.sampleInput(screenToWorld, fallback, 1000);
    expect(f0.aimWorldX).toBe(100);
    expect(f0.aimWorldY).toBe(100);

    // Recent mouse movement -> uses world cursor
    input.recordMouseActivity(40, 60, 2000);
    expect(input.isMouseAimActive(3000)).toBe(true);
    const f1 = input.sampleInput(screenToWorld, fallback, 3000);
    expect(f1.aimWorldX).toBe(540);
    expect(f1.aimWorldY).toBe(560);

    // After 2501ms of keyboard-only play -> cursor aim expires cleanly back to fallback!
    expect(input.isMouseAimActive(4501)).toBe(false);
    const f2 = input.sampleInput(screenToWorld, fallback, 4501);
    expect(f2.aimWorldX).toBe(100);
    expect(f2.aimWorldY).toBe(100);
  });

  it('allows [T] interactProp to open the Boss-Cleared Sanctuary Shrine without needing a mouse click', () => {
    const sim = new GameSimulation({ vocationId: 'knight', seed: 4501 });
    sim.bossDefeated = true;
    sim.props.forEach((p) => {
      p.state = 'used';
    });
    expect(sim.phase).toBe('playing');

    sim.step(
      {
        moveX: 0,
        moveY: 0,
        aimWorldX: sim.player.x,
        aimWorldY: sim.player.y,
        actions: [],
        interactProp: true,
      },
      1 / 60,
    );
    expect(sim.phase).toBe('shrine');
  });

  it('clamps Gauntlet Pace-Setter Ghost samples out of solid wall tiles', () => {
    const spec = getDailyGauntletSpec('2026-12-23');
    const sim = new GameSimulation({
      vocationId: spec.vocationId,
      seed: spec.seed,
      floorNumber: spec.floorNumber,
      startingLevel: spec.startingLevel,
      gauntletMeta: {
        dateKey: spec.dateKey,
        seedCode: spec.seedCode,
        title: spec.title,
        isOfficial: false,
        startingFloor: spec.floorNumber,
      },
    });
    expect(sim.hauntedGhosts.length).toBeGreaterThan(0);

    for (const ghost of sim.hauntedGhosts) {
      for (const sample of ghost.samples) {
        const tx = Math.floor(sample.x / sim.map.tileSize);
        const ty = Math.floor(sample.y / sim.map.tileSize);
        const tile = sim.map.tiles[ty * sim.map.widthTiles + tx];
        expect(tile).not.toBe(TILE_WALL);
      }
    }
  });

  it('includes walkable Forge & Gauntlet stations in Ashgate Temple and responds to chat commands', () => {
    const ids = SANCTUARY_STATIONS.map((s) => s.id);
    expect(ids).toContain('forge');
    expect(ids).toContain('gauntlet');

    const transport = new LocalSanctuaryTransport([]);
    expect(transport.sendPlayerChat('Bruno', 'forge').openStation).toBe('forge');
    expect(transport.sendPlayerChat('Bruno', 'vorak').openStation).toBe('forge');
    expect(transport.sendPlayerChat('Bruno', 'gauntlet').openStation).toBe('gauntlet');
    expect(transport.sendPlayerChat('Bruno', 'daily').openStation).toBe('gauntlet');
  });

  it('sanitizes bidi/control characters and formats M:SS duration for Run Chronicle PNG exports', () => {
    expect(sanitizeCardText('Bruno\u202E\u0007Hero', 20)).toBe('BrunoHero');
    expect(formatRunDuration(0)).toBe('0:00');
    expect(formatRunDuration(65)).toBe('1:05');
    expect(formatRunDuration(312.9)).toBe('5:12');

    const sim = new GameSimulation({
      vocationId: 'druid',
      seed: 4502,
      activeBlessings: ['preservation'],
    });
    sim.elapsedTime = 124;
    const hud = buildHudSnapshot(sim);
    expect(hud.elapsedSeconds).toBe(124);
    expect(hud.preservationActive).toBe(true);
  });

  it('displays accurate stat descriptions for Wand of Inferno and Might Ring', () => {
    expect(getItemDef('wand_of_inferno')?.description).toContain('70% Energy + 30% Fire');
    expect(getItemDef('might_ring')?.description).toContain('20%');
    expect(getItemDef('might_ring')?.description).toContain('18%');
  });
});

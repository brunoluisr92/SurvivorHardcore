import {
  Application,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
  Texture,
} from 'pixi.js';
import type { LootFilterMode } from '../data/affixes';
import { getItemDef } from '../data/items';
import { getMonsterDef } from '../data/monsters';
import { computeSealModifiers } from '../data/seals';
import type { ElementType, VocationId } from '../data/types';
import { computePlayerStats, hasStatus } from '../sim/combat';
import type { GameSimulation } from '../sim/engine';
import { sampleGhostPose } from '../sim/ghosts';
import { TILE_DIRT, TILE_GRATE, TILE_MOSS, TILE_WALL } from '../sim/mapGrid';
import type { SimEvent } from '../sim/types';
import { loadSpriteBundle, type SpriteBundle } from './assetLoader';

interface FloatingLabel {
  text: Text;
  vx: number;
  vy: number;
  age: number;
  maxAge: number;
  popScale: number;
}

interface ParticleVfx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: number;
  age: number;
  maxAge: number;
  shape: 'dot' | 'spark' | 'puff';
}

interface CastCircleVfx {
  x: number;
  y: number;
  radius: number;
  color: number;
  age: number;
  maxAge: number;
}

interface SpriteVfxInstance {
  sprite: Sprite;
  vx: number;
  vy: number;
  spin: number;
  startScaleX: number;
  startScaleY: number;
  endScaleX: number;
  endScaleY: number;
  age: number;
  maxAge: number;
}

interface BurstVfx {
  kind:
    | 'cone'
    | 'beam'
    | 'radial'
    | 'poff'
    | 'spark'
    | 'shield_break'
    | 'magic_shatter'
    | 'aoe'
    | 'slash'
    | 'muzzle';
  x: number;
  y: number;
  angle: number;
  range: number;
  spread: number;
  color: number;
  glow: number;
  element?: ElementType;
  age: number;
  maxAge: number;
}

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

function elementColor(el: ElementType): number {
  switch (el) {
    case 'fire':
      return 0xf26419;
    case 'ice':
      return 0x38bdf8;
    case 'energy':
      return 0x9b5de5;
    case 'earth':
      return 0x52b788;
    case 'death':
      return 0xa855f7;
    case 'holy':
      return 0xfacc15;
    default:
      return 0xe03a3e;
  }
}

export interface AimPreviewState {
  shape: 'cone' | 'beam' | 'aoe_cursor' | 'tile_wall' | 'projectile';
  angle: number;
  targetX: number;
  targetY: number;
  range: number;
  spread: number;
  colorHex: string;
  cancelled: boolean;
}

export class GameRenderer {
  private app: Application;
  private sprites!: SpriteBundle;

  private worldRoot = new Container();
  private floorLayer = new Container();
  private torchGlowLayer = new Container();
  private softGlowTex!: Texture;
  private glowSpritePool: Sprite[] = [];
  private decalGraphics = new Graphics();
  private corpseLayer = new Container();
  private telegraphGraphics = new Graphics();
  private lootSpriteLayer = new Container();
  private ySortedLayer = new Container();
  private vfxSpriteLayer = new Container();
  private vfxGraphics = new Graphics();
  private textLayer = new Container();

  // Dynamic darkness + torchlight + utevo lux lightmap
  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightSprite: Sprite;
  private lightScale = 0.25;
  private beaconGraphics = new Graphics();
  private beaconLabel: Text;

  // Cached entity visuals to prevent per-frame allocations
  private playerSprite!: Sprite;
  private playerAuraGraphics = new Graphics();
  private monsterSprites = new Map<
    number,
    { container: Container; sprite: Sprite; hpBar: Graphics; eliteLabel?: Text }
  >();
  private ghostSprites = new Map<
    string,
    { container: Container; aura: Graphics; sprite: Sprite; label: Text }
  >();
  private propSprites = new Map<
    number,
    { container: Container; sprite: Sprite; aura: Graphics; flameGfx: Graphics; promptText?: Text }
  >();
  private wallSprites: Sprite[] = [];
  private corpseSprites = new Map<number, { sprite: Sprite; stage: 'fresh' | 'bones' }>();
  private groundFieldSprites = new Map<number, Sprite>();
  private lootSprites = new Map<number, Sprite>();
  private rareLootLabels = new Map<number, Text>();
  private tempWallSprites = new Map<number, Sprite>();
  private tempWallGraphics = new Graphics();
  private lootGraphics = new Graphics();
  private rarePillGraphics = new Graphics();
  private projectileGraphics = new Graphics();
  private projectileSprites = new Map<number, Sprite>();
  private brazierEntries: Array<{
    container: Container;
    gfx: Graphics;
    sprite: Sprite | null;
    x: number;
    y: number;
    phase: number;
  }> = [];
  private descentStairsSprite: Sprite | null = null;

  // Active VFX pools
  private castCircles: CastCircleVfx[] = [];
  private spriteVfx: SpriteVfxInstance[] = [];
  private bursts: BurstVfx[] = [];
  private particles: ParticleVfx[] = [];
  private floatingLabels: FloatingLabel[] = [];
  private floatingTextPool: Text[] = [];
  private statusEmitTimer = 0;
  private ambientMotes: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    size: number;
    phase: number;
  }> = [];

  // Camera & cursor state
  cameraX = 0;
  cameraY = 0;
  zoom = 1.45;
  private cursorScreenX = 0;
  private cursorScreenY = 0;
  private aimPreview: AimPreviewState | null = null;
  private shakeTime = 0;
  private shakeDuration = 0.14;
  private shakeIntensity = 0;
  private shakeKickX = 0;
  private shakeKickY = 0;
  hitStopRemaining = 0;
  private lastCritHitStopMs = 0;
  private shieldBreakBadgeTimer = 0;
  enableShake = true;
  enableHitStop = true;
  reducedMotion = false;
  enableHauntedGhosts = true;
  lootFilterMode: LootFilterMode = 'all';

  private currentFloorKey = '';
  private destroyed = false;

  private constructor(app: Application) {
    this.app = app;
    this.ySortedLayer.sortableChildren = true;

    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = 320;
    this.lightCanvas.height = 180;
    this.lightCtx = this.lightCanvas.getContext('2d')!;
    this.lightSprite = new Sprite(Texture.from(this.lightCanvas));
    this.lightSprite.zIndex = 9999;

    this.softGlowTex = GameRenderer.createSoftGlowTexture();
    this.worldRoot.addChild(this.floorLayer);
    this.worldRoot.addChild(this.torchGlowLayer);
    this.worldRoot.addChild(this.decalGraphics);
    this.worldRoot.addChild(this.corpseLayer);
    this.worldRoot.addChild(this.telegraphGraphics);
    this.worldRoot.addChild(this.lootGraphics);
    this.worldRoot.addChild(this.lootSpriteLayer);
    this.worldRoot.addChild(this.ySortedLayer);
    this.worldRoot.addChild(this.tempWallGraphics);
    this.worldRoot.addChild(this.vfxGraphics);
    this.worldRoot.addChild(this.vfxSpriteLayer);
    this.worldRoot.addChild(this.projectileGraphics);
    this.textLayer.addChild(this.rarePillGraphics);
    this.worldRoot.addChild(this.textLayer);

    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.lightSprite);
    this.beaconLabel = new Text({
      text: 'SANCTUARY GUIDE',
      style: new TextStyle({
        fontFamily: 'Cinzel, Georgia, serif',
        fontSize: 10.5,
        fontWeight: '700',
        fill: '#FEF08A',
        stroke: { color: '#09070c', width: 3.4 },
      }),
    });
    this.beaconLabel.anchor.set(0.5);
    this.beaconLabel.visible = false;
    this.app.stage.addChild(this.beaconGraphics);
    this.app.stage.addChild(this.beaconLabel);
  }

  private static createSoftGlowTexture(): Texture {
    const size = 192;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    const r = size * 0.5;
    const g = ctx.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
    g.addColorStop(0.24, 'rgba(255, 255, 255, 0.62)');
    g.addColorStop(0.52, 'rgba(255, 255, 255, 0.22)');
    g.addColorStop(0.78, 'rgba(255, 255, 255, 0.05)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return Texture.from(c);
  }

  static async create(hostEl: HTMLElement): Promise<GameRenderer> {
    const app = new Application();
    await app.init({
      resizeTo: hostEl,
      background: '#090807',
      antialias: true,
      roundPixels: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    app.canvas.style.display = 'block';
    app.canvas.style.cursor = 'crosshair';
    hostEl.appendChild(app.canvas);

    const renderer = new GameRenderer(app);
    renderer.sprites = await loadSpriteBundle();
    return renderer;
  }

  private getPlayerTexture(vocationId: VocationId, attacking: boolean): Texture {
    if (attacking) {
      if (vocationId === 'adventurer') return this.sprites.adventurer_attack;
      if (vocationId === 'sorcerer') return this.sprites.sorcerer_attack;
      if (vocationId === 'paladin') return this.sprites.paladin_attack;
      if (vocationId === 'druid') return this.sprites.druid_attack;
      return this.sprites.knight_attack;
    }
    if (vocationId === 'adventurer') return this.sprites.adventurer;
    if (vocationId === 'sorcerer') return this.sprites.sorcerer;
    if (vocationId === 'paladin') return this.sprites.paladin;
    if (vocationId === 'druid') return this.sprites.druid;
    return this.sprites.knight;
  }

  getCanvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  setCursorScreen(sx: number, sy: number): void {
    this.cursorScreenX = sx;
    this.cursorScreenY = sy;
  }

  setAimPreview(preview: AimPreviewState | null): void {
    this.aimPreview = preview;
  }

  showHeroSpeech(text: string): void {
    const px = this.playerSprite?.x ?? this.cameraX;
    const py = this.playerSprite?.y ?? this.cameraY;
    this.spawnFloatingText(text, px, py - 44, '#FEF08A', 11, 2.2, 1.05);
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const cx = this.app.screen.width * 0.5;
    const cy = this.app.screen.height * 0.5;
    return {
      x: this.cameraX + (sx - cx) / this.zoom,
      y: this.cameraY + (sy - cy) / this.zoom,
    };
  }

  private buildMapLayers(sim: GameSimulation): void {
    const oldFloor = this.floorLayer.removeChildren();
    for (const child of oldFloor) {
      child.destroy({ children: true });
    }
    this.descentStairsSprite = null;
    for (const ws of this.wallSprites) {
      this.ySortedLayer.removeChild(ws);
      ws.destroy();
    }
    this.wallSprites = [];

    const map = sim.map;
    const ts = map.tileSize;
    const biome = sim.floor.biome;

    const hdFloorTex =
      biome === 'necropolis'
        ? this.sprites.tileFloorNecropolisHd
        : biome === 'caldera'
          ? this.sprites.tileFloorCalderaHd
          : biome === 'sanctum'
            ? this.sprites.tileFloorSanctumHd
            : this.sprites.tileFloorHd;
    const hdWallTex =
      biome === 'necropolis'
        ? this.sprites.tileWallNecropolisHd
        : biome === 'caldera'
          ? this.sprites.tileWallCalderaHd
          : biome === 'sanctum'
            ? this.sprites.tileWallSanctumHd
            : this.sprites.tileWallHd;
    const hdWallCapTex =
      biome === 'necropolis'
        ? this.sprites.tileWallCapNecropolisHd
        : biome === 'caldera'
          ? this.sprites.tileWallCapCalderaHd
          : biome === 'sanctum'
            ? this.sprites.tileWallCapSanctumHd
            : this.sprites.tileWallCapCatacombsHd;

    const biomeFloor =
      biome === 'necropolis'
        ? this.sprites.tileFloorNecropolis
        : biome === 'caldera'
          ? this.sprites.tileFloorCaldera
          : biome === 'sanctum'
            ? this.sprites.tileFloorSanctum
            : this.sprites.tileFloor;
    const biomeGrate =
      biome === 'sanctum' ? this.sprites.tileGrateSanctum : this.sprites.tileGrate;
    const biomeWall =
      biome === 'necropolis'
        ? this.sprites.tileWallNecropolis
        : biome === 'caldera'
          ? this.sprites.tileWallCaldera
          : biome === 'sanctum'
            ? this.sprites.tileWallSanctum
            : this.sprites.tileWall;

    // Multi-Variant Non-Repeating Macro-Chunk Floor Builder (value-matched rotations — zero jarring dark checkerboard!)
    if (hdFloorTex) {
      const chunkPx = 128;
      const cols = Math.ceil(map.widthPx / chunkPx);
      const rows = Math.ceil(map.heightPx / chunkPx);
      const stoneTints =
        biome === 'necropolis'
          ? [0xe4e8e2, 0xd8dfd8, 0xd2d8d3, 0xe0e6de]
          : biome === 'caldera'
            ? [0xf5dfd4, 0xebd2c5, 0xe3c6b8, 0xf2d8cb]
            : biome === 'sanctum'
              ? [0xeae0f2, 0xdfd4e8, 0xd8cde2, 0xe6dcf0]
              : [0xffffff, 0xf2eee8, 0xeae6e0, 0xf5f1eb, 0xe5e0da];
      for (let cy = 0; cy < rows; cy++) {
        for (let cx = 0; cx < cols; cx++) {
          const h = ((cx * 73856093) ^ (cy * 19349663) ^ (sim.floor.floorNumber * 83492791)) >>> 0;
          // Use value-matched primary tile until Wave 5.1A generates value-locked Var B tiles (eliminates dark checkerboard seams!)
          const tex = hdFloorTex;
          const sp = new Sprite(tex);
          sp.anchor.set(0.5);
          sp.x = cx * chunkPx + chunkPx * 0.5;
          sp.y = cy * chunkPx + chunkPx * 0.5;
          const scX = (chunkPx / Math.max(1, tex.width)) * ((h & 2) ? -1 : 1);
          const scY = (chunkPx / Math.max(1, tex.height)) * ((h & 4) ? -1 : 1);
          sp.scale.set(scX, scY);
          sp.rotation = (((h >>> 3) & 3) * Math.PI) / 2;
          sp.tint = stoneTints[(h >>> 5) % stoneTints.length]!;
          this.floorLayer.addChild(sp);
        }
      }

      // Biome-specific architectural floor storytelling (distinct silhouettes per dungeon floor!)
      const storyGfx = new Graphics();
      const center = map.getCenterPx();
      if (biome === 'catacombs') {
        // Sunken Catacomb drainage ring & damp stone flagstones around central chamber
        storyGfx.roundRect(center.x - 168, center.y - 124, 336, 248, 8);
        storyGfx.stroke({ color: 0x0b0e12, width: 6, alpha: 0.45 });
        storyGfx.roundRect(center.x - 162, center.y - 118, 324, 236, 6);
        storyGfx.stroke({ color: 0x5c6670, width: 1.5, alpha: 0.22 });
      } else if (biome === 'necropolis') {
        // Ancient limestone ossuary chamber borders & faint cold crypt mist pools
        storyGfx.roundRect(center.x - 210, center.y - 150, 420, 300, 4);
        storyGfx.stroke({ color: 0x7a968c, width: 2, alpha: 0.24 });
        storyGfx.roundRect(center.x - 196, center.y - 136, 392, 272, 2);
        storyGfx.stroke({ color: 0x0b1718, width: 5, alpha: 0.48 });
        for (let k = 0; k < 10; k++) {
          const a = (k * Math.PI * 2) / 10;
          storyGfx.ellipse(
            center.x + Math.cos(a) * 260,
            center.y + Math.sin(a) * 195,
            88,
            52,
          );
          storyGfx.fill({ color: 0x2d5450, alpha: 0.08 });
        }
      } else if (biome === 'caldera') {
        // Glowing subterranean volcanic basalt rift fissures radiating through the caldera!
        for (let r = 0; r < 8; r++) {
          const a = (r * Math.PI * 2) / 8 + 0.28;
          let rx = center.x + Math.cos(a) * 110;
          let ry = center.y + Math.sin(a) * 90;
          storyGfx.moveTo(rx, ry);
          for (let seg = 1; seg <= 5; seg++) {
            const jitter = Math.sin(r * 13 + seg * 7) * 24;
            rx += Math.cos(a) * 62 - Math.sin(a) * jitter * 0.4;
            ry += Math.sin(a) * 52 + Math.cos(a) * jitter * 0.4;
            storyGfx.lineTo(rx, ry);
          }
          storyGfx.stroke({ color: 0xd94c1a, width: 7, alpha: 0.22 });
          storyGfx.stroke({ color: 0xf97316, width: 2.5, alpha: 0.42 });
        }
      } else if (biome === 'sanctum') {
        // Torn crimson-and-tarnished-gold cathedral nave runner & obsidian summoning seal
        storyGfx.rect(center.x - 58, 96, 116, map.heightPx - 192);
        storyGfx.fill({ color: 0x3b111a, alpha: 0.32 });
        storyGfx.rect(center.x - 52, 96, 4, map.heightPx - 192);
        storyGfx.rect(center.x + 48, 96, 4, map.heightPx - 192);
        storyGfx.fill({ color: 0xc89b3c, alpha: 0.22 });
        storyGfx.circle(center.x, center.y, 136);
        storyGfx.stroke({ color: 0x8f56b3, width: 2.5, alpha: 0.28 });
        storyGfx.circle(center.x, center.y, 94);
        storyGfx.stroke({ color: 0xc89b3c, width: 1.5, alpha: 0.24 });
      }
      this.floorLayer.addChild(storyGfx);

      // Subtle low-alpha macro grime & damp shadow modulation blotches breaking up large open arenas
      const grimeGfx = new Graphics();
      const grimeTint =
        biome === 'necropolis' ? 0x071212 : biome === 'caldera' ? 0x160906 : biome === 'sanctum' ? 0x100716 : 0x090807;
      for (let i = 0; i < 26; i++) {
        const h = ((i * 2654435761) ^ (sim.floor.floorNumber * 1013904223)) >>> 0;
        const gx = 96 + (h % Math.max(1, map.widthPx - 192));
        const gy = 96 + ((h >>> 11) % Math.max(1, map.heightPx - 192));
        const rx = 54 + (h % 68);
        const ry = 40 + ((h >>> 7) % 52);
        grimeGfx.ellipse(gx, gy, rx, ry);
        grimeGfx.fill({ color: grimeTint, alpha: 0.08 + ((h >>> 4) % 6) * 0.01 });
      }
      this.floorLayer.addChild(grimeGfx);
    }

    // High-res hand-painted 2.5D oblique gothic stone wall texture + connected top-caps!
    const activeWallTex = hdWallTex ?? biomeWall;
    const floorAccentGfx = new Graphics();
    const isWallAt = (tx: number, ty: number) =>
      tx >= 0 && ty >= 0 && tx < map.widthTiles && ty < map.heightTiles && map.tiles[ty * map.widthTiles + tx] === TILE_WALL;
    const edgeHiCol =
      biome === 'necropolis'
        ? 0x6f847c
        : biome === 'caldera'
          ? 0x8a5846
          : biome === 'sanctum'
            ? 0x7b638a
            : 0x6b6054;
    const edgeSideCol =
      biome === 'necropolis'
        ? 0x566b64
        : biome === 'caldera'
          ? 0x6e4436
          : biome === 'sanctum'
            ? 0x634d72
            : 0x5c5247;

    for (let ty = 0; ty < map.heightTiles; ty++) {
      let rowEdgeGfx: Graphics | null = null;
      for (let tx = 0; tx < map.widthTiles; tx++) {
        const tile = map.tiles[ty * map.widthTiles + tx]!;
        const cellHash = ((tx * 374761393) ^ (ty * 668265263) ^ (sim.floor.floorNumber * 1442695041)) >>> 0;

        if (!hdFloorTex) {
          let tex = biomeFloor;
          if (tile === TILE_MOSS) tex = biome === 'necropolis' ? this.sprites.tileMossNecropolis : this.sprites.tileMoss;
          else if (tile === TILE_DIRT) tex = biome === 'catacombs' ? this.sprites.tileDirt : biomeFloor;
          else if (tile === TILE_GRATE) tex = biomeGrate;

          const floorSprite = new Sprite(tex);
          floorSprite.x = tx * ts;
          floorSprite.y = ty * ts;
          floorSprite.width = ts;
          floorSprite.height = ts;
          this.floorLayer.addChild(floorSprite);
        } else if (tile === TILE_GRATE) {
          // Recessed forged-iron HD-2D floor drainage grate with dark grime rim
          floorAccentGfx.rect(tx * ts, ty * ts, ts, ts);
          floorAccentGfx.fill({ color: 0x090807, alpha: 0.48 });
          const grateSprite = new Sprite(this.sprites.tileGrateHd ?? biomeGrate);
          grateSprite.x = tx * ts + 2;
          grateSprite.y = ty * ts + 2;
          grateSprite.width = ts - 4;
          grateSprite.height = ts - 4;
          grateSprite.alpha = 0.88;
          this.floorLayer.addChild(grateSprite);
        } else if (tile === TILE_MOSS) {
          if (this.sprites.tileMossHd && (biome === 'catacombs' || biome === 'necropolis')) {
            const mossSprite = new Sprite(this.sprites.tileMossHd);
            mossSprite.anchor.set(0.5);
            mossSprite.x = tx * ts + 16 + ((cellHash % 9) - 4);
            mossSprite.y = ty * ts + 16 + (((cellHash >>> 4) % 9) - 4);
            const msc = (30 + (cellHash % 10)) / Math.max(1, this.sprites.tileMossHd.width);
            mossSprite.scale.set(((cellHash & 1) ? 1 : -1) * msc, msc);
            mossSprite.rotation = ((cellHash >>> 6) % 360) * (Math.PI / 180);
            mossSprite.alpha = 0.54;
            mossSprite.tint = biome === 'necropolis' ? 0x4b6e65 : 0x4e6b44;
            this.floorLayer.addChild(mossSprite);
          } else {
            // Caldera & Sanctum use scorched basalt embers / abyssal rune soot instead of woodland moss!
            const scorchCol = biome === 'caldera' ? 0x9a3412 : biome === 'sanctum' ? 0x4c1d95 : 0x264428;
            floorAccentGfx.ellipse(tx * ts + 16, ty * ts + 16, 13, 9);
            floorAccentGfx.fill({ color: scorchCol, alpha: biome === 'caldera' ? 0.28 : 0.22 });
          }
        } else if (tile === TILE_DIRT) {
          // Organic dark-medieval scatter decals (stone rubble, dried blood grime, ossuary bones, magma/ritual cracks!)
          const pick = cellHash % 10;
          const decTex =
            (biome === 'caldera' || biome === 'sanctum') && pick === 0
              ? this.sprites.decalBiomeAccentHd
              : (biome === 'catacombs' || biome === 'necropolis') && pick <= 1
                ? this.sprites.decalBonesOssuaryHd
                : pick <= 4
                  ? this.sprites.decalBloodGrimeHd
                  : this.sprites.decalCracksRubbleHd;
          if (decTex) {
            const dec = new Sprite(decTex);
            dec.anchor.set(0.5);
            dec.x = tx * ts + 16 + ((cellHash % 11) - 5);
            dec.y = ty * ts + 16 + (((cellHash >>> 4) % 11) - 5);
            const targetSize = 36 + ((cellHash >>> 8) % 18);
            const dsc = targetSize / Math.max(1, decTex.width);
            dec.scale.set(((cellHash & 1) ? 1 : -1) * dsc, dsc);
            dec.rotation = (((cellHash >>> 12) % 360) * Math.PI) / 180;
            dec.alpha = pick <= 4 ? 0.68 : 0.78;
            this.floorLayer.addChild(dec);
          } else {
            floorAccentGfx.ellipse(tx * ts + 16, ty * ts + 16, 14, 10);
            floorAccentGfx.fill({ color: 0x1c1410, alpha: 0.24 });
          }
        }

        if (tile === TILE_WALL) {
          const wallSouth = isWallAt(tx, ty + 1);
          const wallNorth = isWallAt(tx, ty - 1);
          const wallWest = isWallAt(tx - 1, ty);
          const wallEast = isWallAt(tx + 1, ty);

          if (wallSouth && hdWallCapTex) {
            // Connected solid top-cap for interior wall tiles (eliminates stacked Venetian-blind pillars!)
            const capSprite = new Sprite(hdWallCapTex);
            capSprite.x = tx * ts;
            capSprite.y = ty * ts - 16;
            capSprite.width = ts;
            capSprite.height = ts;
            capSprite.zIndex = (ty + 1) * ts - 1;
            this.ySortedLayer.addChild(capSprite);
            this.wallSprites.push(capSprite);
          } else {
            const wallSprite = new Sprite(activeWallTex);
            wallSprite.x = tx * ts;
            wallSprite.y = ty * ts - 16;
            wallSprite.width = ts;
            wallSprite.height = ts + 16;
            wallSprite.zIndex = (ty + 1) * ts;
            this.ySortedLayer.addChild(wallSprite);
            this.wallSprites.push(wallSprite);
          }

          // Per-row Y-sorted architectural bevels on exposed N/E/W faces (never draws on top of entities in front!)
          if (!wallNorth || !wallWest || !wallEast) {
            if (!rowEdgeGfx) {
              rowEdgeGfx = new Graphics();
              rowEdgeGfx.zIndex = (ty + 1) * ts + 0.5;
              this.ySortedLayer.addChild(rowEdgeGfx);
              this.wallSprites.push(rowEdgeGfx as unknown as Sprite);
            }
            const wx0 = tx * ts;
            const wy0 = ty * ts - 16;
            if (!wallNorth) {
              rowEdgeGfx.moveTo(wx0, wy0 + 1);
              rowEdgeGfx.lineTo(wx0 + ts, wy0 + 1);
              rowEdgeGfx.stroke({ color: edgeHiCol, width: 1, alpha: 0.42 });
            }
            if (!wallWest) {
              rowEdgeGfx.moveTo(wx0 + 0.5, wy0);
              rowEdgeGfx.lineTo(wx0 + 0.5, wy0 + (wallSouth ? ts : ts + 16));
              rowEdgeGfx.stroke({ color: edgeSideCol, width: 1, alpha: 0.34 });
            }
            if (!wallEast) {
              rowEdgeGfx.moveTo(wx0 + ts - 0.5, wy0);
              rowEdgeGfx.lineTo(wx0 + ts - 0.5, wy0 + (wallSouth ? ts : ts + 16));
              rowEdgeGfx.stroke({ color: 0x090807, width: 1.5, alpha: 0.72 });
            }
          }
        }
      }
    }
    this.floorLayer.addChild(floorAccentGfx);

    // Rich 3-step Diablo II / Grim Dawn Multi-Directional Wall Cast Shadows & AO Base Skirting
    const wallShadow = new Graphics();
    for (let ty = 0; ty < map.heightTiles; ty++) {
      for (let tx = 0; tx < map.widthTiles; tx++) {
        if (!isWallAt(tx, ty)) continue;
        const x0 = tx * ts;
        const y0 = ty * ts;
        // Deep 3-step south base AO + cast shadow
        if (!isWallAt(tx, ty + 1)) {
          wallShadow.rect(x0, y0 + ts, ts, 4);
          wallShadow.fill({ color: 0x060505, alpha: 0.72 });
          wallShadow.rect(x0, y0 + ts + 4, ts, 8);
          wallShadow.fill({ color: 0x060505, alpha: 0.38 });
          wallShadow.rect(x0, y0 + ts + 12, ts, 8);
          wallShadow.fill({ color: 0x060505, alpha: 0.14 });
        }
        // Top-left key-light east cast shadow along pillar/wall flanks
        if (!isWallAt(tx + 1, ty)) {
          wallShadow.rect(x0 + ts, y0, 8, ts);
          wallShadow.fill({ color: 0x060505, alpha: 0.36 });
          wallShadow.rect(x0 + ts + 8, y0, 8, ts);
          wallShadow.fill({ color: 0x060505, alpha: 0.14 });
        }
        // Subtle west & north contact AO crevice skirting
        if (!isWallAt(tx - 1, ty)) {
          wallShadow.rect(x0 - 4, y0, 4, ts);
          wallShadow.fill({ color: 0x060505, alpha: 0.28 });
        }
        if (!isWallAt(tx, ty - 1)) {
          wallShadow.rect(x0, y0 - 4, ts, 4);
          wallShadow.fill({ color: 0x060505, alpha: 0.24 });
        }
      }
    }
    this.floorLayer.addChild(wallShadow);

    // Y-sorted 2.5D HD-2D wrought-iron dungeon braziers (so heroes & monsters walk properly in front of / behind them!)
    for (const old of this.brazierEntries) {
      this.ySortedLayer.removeChild(old.container);
      old.container.destroy({ children: true });
    }
    this.brazierEntries = [];
    for (const torch of map.torches) {
      const container = new Container();
      container.x = torch.x;
      container.y = torch.y;
      container.zIndex = torch.y + 4;
      const gfx = new Graphics();
      container.addChild(gfx);
      let sprite: Sprite | null = null;
      if (this.sprites.tileBrazierHd) {
        sprite = new Sprite(this.sprites.tileBrazierHd);
        sprite.anchor.set(0.5, 0.86);
        const bsc = 40 / Math.max(1, this.sprites.tileBrazierHd.height);
        sprite.scale.set(bsc);
        container.addChild(sprite);
      }
      this.ySortedLayer.addChild(container);
      this.brazierEntries.push({ container, gfx, sprite, x: torch.x, y: torch.y, phase: torch.flickerPhase });
    }

    // Create player sprite
    if (this.playerSprite) {
      this.ySortedLayer.removeChild(this.playerSprite);
      this.ySortedLayer.removeChild(this.playerAuraGraphics);
      this.playerSprite.destroy();
    }
    const vocTex = this.getPlayerTexture(sim.player.vocationId, false);
    this.playerSprite = new Sprite(vocTex);
    this.playerSprite.anchor.set(0.5, 0.72);
    this.ySortedLayer.addChild(this.playerAuraGraphics);
    this.ySortedLayer.addChild(this.playerSprite);

    // Seed 75 camera-wrapped atmospheric dark-medieval motes (dust, tomb ash, rising caldera embers, ritual sparks!)
    this.ambientMotes = [];
    for (let i = 0; i < 75; i++) {
      this.ambientMotes.push({
        x: sim.player.x + (Math.random() - 0.5) * 960,
        y: sim.player.y + (Math.random() - 0.5) * 640,
        vx: (Math.random() - 0.5) * 14,
        vy: -7 - Math.random() * 14,
        size: 1.1 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.cameraX = sim.player.x;
    this.cameraY = sim.player.y;
    this.currentFloorKey = `${sim.floor.id}_${sim.floor.floorNumber}`;
  }

  private getMonsterTexture(defId: string, attacking = false): Texture {
    switch (defId) {
      case 'rat':
        return attacking ? this.sprites.rat_attack : this.sprites.rat;
      case 'carrion_wyrm':
        return attacking ? this.sprites.carrion_wyrm_attack : this.sprites.carrion_wyrm;
      case 'skeleton':
        return attacking ? this.sprites.skeleton_attack : this.sprites.skeleton;
      case 'minotaur_archer':
        return attacking ? this.sprites.minotaur_archer_attack : this.sprites.minotaur_archer;
      case 'dread_eye':
        return attacking ? this.sprites.dread_eye_attack : this.sprites.dread_eye;
      case 'poison_spider':
        return attacking ? this.sprites.poison_spider_attack : this.sprites.poison_spider;
      case 'cyclops':
        return attacking ? this.sprites.cyclops_attack : this.sprites.cyclops;
      case 'giant_spider':
        return attacking ? this.sprites.giant_spider_attack : this.sprites.giant_spider;
      case 'dragon':
        return attacking ? this.sprites.dragon_attack : this.sprites.dragon;
      case 'cinderlord':
        return attacking ? this.sprites.cinderlord_attack : this.sprites.cinderlord;
      case 'vampire':
        return attacking ? this.sprites.vampire_attack : this.sprites.vampire;
      case 'necromancer':
        return attacking ? this.sprites.necromancer_attack : this.sprites.necromancer;
      case 'banshee':
        return attacking ? this.sprites.banshee_attack : this.sprites.banshee;
      case 'arch_lich':
        return attacking ? this.sprites.arch_lich_attack : this.sprites.arch_lich;
      case 'magma_elemental':
        return attacking ? this.sprites.magma_elemental_attack : this.sprites.magma_elemental;
      case 'venom_wyvern':
        return attacking ? this.sprites.venom_wyvern_attack : this.sprites.venom_wyvern;
      case 'pyre_wyrm':
        return attacking ? this.sprites.pyre_wyrm_attack : this.sprites.pyre_wyrm;
      case 'hellhound':
        return attacking ? this.sprites.hellhound_attack : this.sprites.hellhound;
      case 'shadow_warlock':
        return attacking ? this.sprites.shadow_warlock_attack : this.sprites.shadow_warlock;
      case 'abyssal_overlord':
        return attacking ? this.sprites.abyssal_overlord_attack : this.sprites.abyssal_overlord;
      case 'treasure_goblin':
        return this.sprites.treasure_goblin;
      default:
        return attacking ? this.sprites.rat_attack : this.sprites.rat;
    }
  }

  private getDecayedCorpseArchetype(
    defId: string,
  ): 'bones' | 'beast_carcass' | 'ash_embers' | 'ectoplasm_shroud' {
    switch (defId) {
      case 'rat':
      case 'carrion_wyrm':
      case 'poison_spider':
      case 'giant_spider':
      case 'dragon':
      case 'venom_wyvern':
        return 'beast_carcass';
      case 'cinderlord':
      case 'magma_elemental':
      case 'pyre_wyrm':
      case 'hellhound':
      case 'abyssal_overlord':
        return 'ash_embers';
      case 'dread_eye':
      case 'banshee':
      case 'arch_lich':
      case 'shadow_warlock':
        return 'ectoplasm_shroud';
      default:
        return 'bones';
    }
  }

  private getDecayedCorpseTexture(defId: string): Texture | null {
    const arch = this.getDecayedCorpseArchetype(defId);
    if (arch === 'beast_carcass') return this.sprites.corpseBeastCarcass ?? this.sprites.corpseBones;
    if (arch === 'ash_embers') return this.sprites.corpseAshEmbers ?? this.sprites.corpseBones;
    if (arch === 'ectoplasm_shroud') {
      return this.sprites.corpseEctoplasmShroud ?? this.sprites.corpseBones;
    }
    return this.sprites.corpseBones;
  }

  private spawnSpriteVfx(
    tex: Texture | null,
    opts: {
      x: number;
      y: number;
      rotation?: number;
      tint?: number;
      anchorX?: number;
      anchorY?: number;
      startScaleX: number;
      startScaleY?: number;
      endScaleX: number;
      endScaleY?: number;
      vx?: number;
      vy?: number;
      spin?: number;
      maxAge: number;
      additive?: boolean;
      toGround?: boolean;
    },
  ): void {
    if (!tex) return;
    if (this.spriteVfx.length > 90) {
      const old = this.spriteVfx.shift()!;
      old.sprite.parent?.removeChild(old.sprite);
      old.sprite.destroy();
    }
    const s = new Sprite(tex);
    s.anchor.set(opts.anchorX ?? 0.5, opts.anchorY ?? 0.5);
    s.x = opts.x;
    s.y = opts.y;
    s.rotation = opts.rotation ?? 0;
    if (opts.tint !== undefined) s.tint = opts.tint;
    if (opts.additive) s.blendMode = 'add';
    const startSY = opts.startScaleY ?? opts.startScaleX;
    const endSY = opts.endScaleY ?? opts.endScaleX;
    s.scale.set(opts.startScaleX, startSY);

    if (opts.toGround) {
      s.zIndex = opts.y - 200;
      this.ySortedLayer.addChild(s);
    } else {
      this.vfxSpriteLayer.addChild(s);
    }

    this.spriteVfx.push({
      sprite: s,
      vx: opts.vx ?? 0,
      vy: opts.vy ?? 0,
      spin: opts.spin ?? 0,
      startScaleX: opts.startScaleX,
      startScaleY: startSY,
      endScaleX: opts.endScaleX,
      endScaleY: endSY,
      age: 0,
      maxAge: opts.maxAge,
    });
  }

  private spawnFloatingText(
    msg: string,
    x: number,
    y: number,
    fillHex: string,
    fontSize = 11,
    duration = 0.85,
    popScale = 1.18,
  ): void {
    let text: Text;
    if (this.floatingLabels.length >= 60) {
      const oldest = this.floatingLabels.shift()!;
      text = oldest.text;
    } else if (this.floatingTextPool.length > 0) {
      text = this.floatingTextPool.pop()!;
      text.visible = true;
    } else {
      text = new Text({
        text: '',
        style: new TextStyle({
          fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
          fontSize: 12,
          fill: '#ffffff',
          stroke: { color: '#09070c', width: 3.2 },
          fontWeight: '700',
        }),
      });
      text.anchor.set(0.5);
      this.textLayer.addChild(text);
    }

    const isBanner = msg.includes('LEVEL') || msg.includes('SHIELD') || msg.includes('★') || msg.includes('✦');
    const targetFont = isBanner ? 'Cinzel, Georgia, serif' : 'Plus Jakarta Sans, system-ui, sans-serif';
    if (text.style.fontFamily !== targetFont) text.style.fontFamily = targetFont;
    if (text.style.fontSize !== fontSize + 1) text.style.fontSize = fontSize + 1;
    if (text.style.fill !== fillHex) text.style.fill = fillHex;
    if (text.text !== msg) text.text = msg;

    // Prevent overlapping stacked overhead incantations / rapid damage popups
    let spawnY = y;
    for (const existing of this.floatingLabels) {
      if (Math.abs(existing.text.x - x) < 42 && Math.abs(existing.text.y - spawnY) < 14) {
        spawnY = existing.text.y - 14;
      }
    }
    text.x = x;
    text.y = spawnY;
    text.alpha = 1;
    text.scale.set(popScale);

    this.floatingLabels.push({
      text,
      vx: (Math.random() - 0.5) * 14,
      vy: -32,
      age: 0,
      maxAge: duration,
      popScale,
    });
  }

  private triggerShake(intensity: number, duration: number, kickX = 0, kickY = 0): void {
    if (!this.enableShake || this.reducedMotion) return;
    this.shakeIntensity = Math.max(this.shakeIntensity * 0.5, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeDuration = Math.max(this.shakeTime, duration);
    this.shakeKickX = kickX;
    this.shakeKickY = kickY;
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    primaryCol: number,
    accentCol: number,
    speed: number,
    shape: 'dot' | 'spark' | 'puff',
    gravity = 140,
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= 240) {
        this.particles.shift();
      }
      const ang = Math.random() * Math.PI * 2;
      const spd = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 8,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (shape === 'puff' ? 22 : 16),
        gravity: shape === 'puff' ? -30 : gravity,
        size: shape === 'puff' ? 4 + Math.random() * 4 : 2.2 + Math.random() * 2.2,
        color: i % 3 === 0 ? accentCol : primaryCol,
        age: 0,
        maxAge: shape === 'puff' ? 0.32 + Math.random() * 0.2 : 0.22 + Math.random() * 0.22,
        shape,
      });
    }
  }

  consumeEvents(events: SimEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'spell_cast': {
          const color = hexToNum(ev.colorHex);
          const glow = hexToNum(ev.glowHex);
          // Crisp overhead English combat shout
          this.spawnFloatingText(ev.shout, ev.x, ev.y - 34, '#FFA94D', 10, 1.05);

          // Ornate AI pixel-art rotating cast sigil beneath caster!
          if (this.sprites.vfxCastSigil) {
            const targetSize = ev.heavy ? 105 : 70;
            const sc = targetSize / Math.max(1, this.sprites.vfxCastSigil.width);
            this.spawnSpriteVfx(this.sprites.vfxCastSigil, {
              x: ev.x,
              y: ev.y + 4,
              tint: color,
              startScaleX: sc * 0.72,
              endScaleX: sc * 1.15,
              spin: 3.4,
              maxAge: ev.heavy ? 0.55 : 0.4,
              additive: true,
              toGround: true,
            });
          } else {
            this.castCircles.push({
              x: ev.x,
              y: ev.y + 4,
              radius: ev.heavy ? 42 : 28,
              color,
              age: 0,
              maxAge: ev.heavy ? 0.5 : 0.34,
            });
          }

          // Spawn dedicated dark-medieval HD-2D spell VFX sprites per shape & element!
          if (ev.shape === 'cone' && ev.element === 'fire' && this.sprites.vfxFirePlume) {
            const sc = 58 / Math.max(1, this.sprites.vfxFirePlume.width);
            for (let i = 0; i < 6; i++) {
              const frac = (i + 0.5) / 6;
              const a = ev.aimAngle + (frac - 0.5) * ev.spread * 1.65;
              const dist = ev.range * (0.35 + (i % 3) * 0.24);
              this.spawnSpriteVfx(this.sprites.vfxFirePlume, {
                x: ev.x + Math.cos(a) * (dist * 0.4),
                y: ev.y + Math.sin(a) * (dist * 0.4),
                vx: Math.cos(a) * (dist * 2.1),
                vy: Math.sin(a) * (dist * 2.1) - 18,
                rotation: a + Math.PI / 2,
                startScaleX: sc * 0.55,
                endScaleX: sc * 1.15,
                maxAge: 0.36 + (i % 2) * 0.08,
                additive: true,
              });
            }
          } else if (ev.shape === 'cone' && ev.element === 'ice' && this.sprites.vfxFrostShard) {
            const sc = 56 / Math.max(1, this.sprites.vfxFrostShard.width);
            for (let i = 0; i < 6; i++) {
              const frac = (i + 0.5) / 6;
              const a = ev.aimAngle + (frac - 0.5) * ev.spread * 1.65;
              const dist = ev.range * (0.35 + (i % 3) * 0.24);
              this.spawnSpriteVfx(this.sprites.vfxFrostShard, {
                x: ev.x + Math.cos(a) * (dist * 0.38),
                y: ev.y + Math.sin(a) * (dist * 0.38),
                vx: Math.cos(a) * (dist * 2.15),
                vy: Math.sin(a) * (dist * 2.15),
                rotation: a,
                startScaleX: sc * 0.52,
                endScaleX: sc * 1.12,
                maxAge: 0.36 + (i % 2) * 0.07,
                additive: true,
              });
            }
          } else if (ev.shape === 'cone' && ev.element === 'earth' && (this.sprites.vfxPoisonCloud || this.sprites.vfxBriarWall)) {
            const cloudTex = this.sprites.vfxPoisonCloud;
            const briarTex = this.sprites.vfxBriarWall;
            for (let i = 0; i < 5; i++) {
              const frac = (i + 0.5) / 5;
              const a = ev.aimAngle + (frac - 0.5) * ev.spread * 1.6;
              const dist = ev.range * (0.38 + (i % 3) * 0.22);
              if (briarTex && i % 2 === 0) {
                const bsc = 46 / Math.max(1, briarTex.width);
                this.spawnSpriteVfx(briarTex, {
                  x: ev.x + Math.cos(a) * dist * 0.72,
                  y: ev.y + Math.sin(a) * dist * 0.72,
                  startScaleX: bsc * 0.45,
                  endScaleX: bsc * 1.05,
                  maxAge: 0.42,
                  additive: false,
                });
              }
              if (cloudTex) {
                const csc = 64 / Math.max(1, cloudTex.width);
                this.spawnSpriteVfx(cloudTex, {
                  x: ev.x + Math.cos(a) * (dist * 0.42),
                  y: ev.y + Math.sin(a) * (dist * 0.42),
                  vx: Math.cos(a) * (dist * 1.6),
                  vy: Math.sin(a) * (dist * 1.6),
                  spin: (i % 2 === 0 ? 1 : -1) * 1.8,
                  startScaleX: csc * 0.55,
                  endScaleX: csc * 1.2,
                  maxAge: 0.44,
                  additive: false,
                });
              }
            }
          } else if (ev.shape === 'cone' && ev.element === 'energy' && this.sprites.vfxLightningBolt) {
            const baseW = Math.max(1, this.sprites.vfxLightningBolt.width);
            for (let ray = -1; ray <= 1; ray++) {
              const a = ev.aimAngle + ray * ev.spread * 0.55;
              this.spawnSpriteVfx(this.sprites.vfxLightningBolt, {
                x: ev.x,
                y: ev.y,
                anchorX: 0.06,
                anchorY: 0.5,
                rotation: a,
                startScaleX: (ev.range / baseW) * 0.85,
                startScaleY: 0.55,
                endScaleX: (ev.range / baseW) * 1.05,
                endScaleY: 0.72,
                maxAge: 0.32,
                additive: true,
              });
            }
          } else if (ev.shape === 'cone' && ev.element === 'physical') {
            const slashTex = ev.heavy && this.sprites.vfxBloodCleave ? this.sprites.vfxBloodCleave : this.sprites.vfxSteelSlash;
            if (slashTex) {
              const isBlood = slashTex === this.sprites.vfxBloodCleave;
              const sc = (ev.range * 1.2) / Math.max(1, slashTex.width);
              this.spawnSpriteVfx(slashTex, {
                x: ev.x + Math.cos(ev.aimAngle) * 26,
                y: ev.y + Math.sin(ev.aimAngle) * 26,
                rotation: ev.aimAngle,
                startScaleX: sc * 0.78,
                endScaleX: sc * 1.14,
                maxAge: 0.28,
                additive: !isBlood,
              });
            }
          } else if (ev.shape === 'beam' && this.sprites.vfxLightningBolt) {
            const baseW = Math.max(1, this.sprites.vfxLightningBolt.width);
            this.spawnSpriteVfx(this.sprites.vfxLightningBolt, {
              x: ev.x,
              y: ev.y,
              anchorX: 0.05,
              anchorY: 0.5,
              rotation: ev.aimAngle,
              startScaleX: (ev.range / baseW) * 1.04,
              startScaleY: 0.7,
              endScaleX: (ev.range / baseW) * 1.06,
              endScaleY: 0.42,
              maxAge: 0.34,
              additive: true,
            });
          } else if (ev.shape === 'radial') {
            if (ev.element === 'physical') {
              const slashTex = ev.heavy && this.sprites.vfxBloodCleave ? this.sprites.vfxBloodCleave : this.sprites.vfxSteelSlash;
              if (slashTex) {
                const isBlood = slashTex === this.sprites.vfxBloodCleave;
                const sc = (ev.range * 1.5) / Math.max(1, slashTex.width);
                for (let k = 0; k < 2; k++) {
                  this.spawnSpriteVfx(slashTex, {
                    x: ev.x,
                    y: ev.y,
                    rotation: k * Math.PI,
                    startScaleX: sc * 0.72,
                    endScaleX: sc * 1.08,
                    spin: 12,
                    maxAge: ev.heavy ? 0.36 : 0.26,
                    additive: !isBlood,
                  });
                }
              }
            } else if (ev.element === 'fire' && this.sprites.vfxFirePlume) {
              const sc = 78 / Math.max(1, this.sprites.vfxFirePlume.width);
              for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI * 2) / 8;
                this.spawnSpriteVfx(this.sprites.vfxFirePlume, {
                  x: ev.x + Math.cos(a) * 28,
                  y: ev.y + Math.sin(a) * 28,
                  vx: Math.cos(a) * 240,
                  vy: Math.sin(a) * 240 - 20,
                  rotation: a + Math.PI / 2,
                  startScaleX: sc * 0.6,
                  endScaleX: sc * 1.25,
                  maxAge: 0.44,
                  additive: true,
                });
              }
            } else if (ev.element === 'ice' && this.sprites.vfxFrostShard) {
              const sc = 76 / Math.max(1, this.sprites.vfxFrostShard.width);
              for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI * 2) / 8;
                this.spawnSpriteVfx(this.sprites.vfxFrostShard, {
                  x: ev.x + Math.cos(a) * 26,
                  y: ev.y + Math.sin(a) * 26,
                  vx: Math.cos(a) * 220,
                  vy: Math.sin(a) * 220,
                  rotation: a,
                  startScaleX: sc * 0.55,
                  endScaleX: sc * 1.2,
                  maxAge: 0.44,
                  additive: true,
                });
              }
            } else if (ev.element === 'holy' && this.sprites.vfxHolySpear) {
              const sc = 72 / Math.max(1, this.sprites.vfxHolySpear.width);
              for (let k = 0; k < 8; k++) {
                const a = (k * Math.PI * 2) / 8;
                this.spawnSpriteVfx(this.sprites.vfxHolySpear, {
                  x: ev.x + Math.cos(a) * 20,
                  y: ev.y + Math.sin(a) * 20,
                  vx: Math.cos(a) * 260,
                  vy: Math.sin(a) * 260,
                  rotation: a,
                  startScaleX: sc * 0.72,
                  endScaleX: sc * 1.12,
                  maxAge: 0.4,
                  additive: true,
                });
              }
            } else if (ev.element === 'earth' && (this.sprites.vfxBriarWall || this.sprites.vfxPoisonCloud)) {
              for (let k = 0; k < 6; k++) {
                const a = (k * Math.PI * 2) / 6;
                if (this.sprites.vfxBriarWall) {
                  const bsc = 54 / Math.max(1, this.sprites.vfxBriarWall.width);
                  this.spawnSpriteVfx(this.sprites.vfxBriarWall, {
                    x: ev.x + Math.cos(a) * (ev.range * 0.55),
                    y: ev.y + Math.sin(a) * (ev.range * 0.55),
                    startScaleX: bsc * 0.45,
                    endScaleX: bsc * 1.1,
                    maxAge: 0.46,
                    additive: false,
                  });
                }
                if (this.sprites.vfxPoisonCloud) {
                  const csc = 74 / Math.max(1, this.sprites.vfxPoisonCloud.width);
                  this.spawnSpriteVfx(this.sprites.vfxPoisonCloud, {
                    x: ev.x + Math.cos(a) * 24,
                    y: ev.y + Math.sin(a) * 24,
                    vx: Math.cos(a) * 155,
                    vy: Math.sin(a) * 155,
                    spin: (k % 2 === 0 ? 1 : -1) * 1.6,
                    startScaleX: csc * 0.6,
                    endScaleX: csc * 1.25,
                    maxAge: 0.48,
                    additive: false,
                  });
                }
              }
            } else if (ev.element === 'energy' && this.sprites.vfxLightningBolt) {
              const baseW = Math.max(1, this.sprites.vfxLightningBolt.width);
              for (let k = 0; k < 6; k++) {
                const a = (k * Math.PI * 2) / 6;
                this.spawnSpriteVfx(this.sprites.vfxLightningBolt, {
                  x: ev.x,
                  y: ev.y,
                  anchorX: 0.05,
                  anchorY: 0.5,
                  rotation: a,
                  startScaleX: (ev.range / baseW) * 0.9,
                  startScaleY: 0.65,
                  endScaleX: (ev.range / baseW) * 1.05,
                  endScaleY: 0.35,
                  maxAge: 0.4,
                  additive: true,
                });
              }
            }
          } else if (ev.shape === 'aoe_cursor') {
            if (ev.element === 'holy' && this.sprites.vfxHolySpear) {
              const sc = 64 / Math.max(1, this.sprites.vfxHolySpear.width);
              for (let k = 0; k < 6; k++) {
                const a = (k * Math.PI * 2) / 6;
                const ox = Math.cos(a) * (16 + (k % 2) * 18);
                const oy = Math.sin(a) * (12 + (k % 2) * 14);
                this.spawnSpriteVfx(this.sprites.vfxHolySpear, {
                  x: ev.targetX + ox,
                  y: ev.targetY + oy - 62,
                  vy: 210,
                  rotation: Math.PI / 2,
                  startScaleX: sc * 0.85,
                  endScaleX: sc * 1.05,
                  maxAge: 0.34 + (k % 3) * 0.04,
                  additive: true,
                });
              }
            } else if (ev.element === 'ice' && this.sprites.vfxFrostShard) {
              const sc = 76 / Math.max(1, this.sprites.vfxFrostShard.width);
              for (let k = 0; k < 5; k++) {
                const a = (k * Math.PI * 2) / 5;
                this.spawnSpriteVfx(this.sprites.vfxFrostShard, {
                  x: ev.targetX + Math.cos(a) * 12,
                  y: ev.targetY + Math.sin(a) * 12,
                  vx: Math.cos(a) * 78,
                  vy: Math.sin(a) * 78,
                  rotation: a,
                  startScaleX: sc * 0.55,
                  endScaleX: sc * 1.18,
                  maxAge: 0.38,
                  additive: true,
                });
              }
            } else if (this.sprites.vfxFirePlume) {
              const sc = 74 / Math.max(1, this.sprites.vfxFirePlume.width);
              for (let k = 0; k < 5; k++) {
                const a = (k * Math.PI * 2) / 5;
                this.spawnSpriteVfx(this.sprites.vfxFirePlume, {
                  x: ev.targetX + Math.cos(a) * 14,
                  y: ev.targetY + Math.sin(a) * 14,
                  vx: Math.cos(a) * 85,
                  vy: Math.sin(a) * 85 - 22,
                  startScaleX: sc * 0.55,
                  endScaleX: sc * 1.15,
                  maxAge: 0.38,
                  additive: true,
                });
              }
            }
          }

          if (ev.shape === 'cone') {
            this.bursts.push({
              kind: 'cone',
              x: ev.x,
              y: ev.y,
              angle: ev.aimAngle,
              range: ev.range,
              spread: ev.spread,
              color,
              glow,
              element: ev.element,
              age: 0,
              maxAge: 0.36,
            });
          } else if (ev.shape === 'beam') {
            this.bursts.push({
              kind: 'beam',
              x: ev.x,
              y: ev.y,
              angle: ev.aimAngle,
              range: ev.range,
              spread: ev.spread,
              color,
              glow,
              element: ev.element,
              age: 0,
              maxAge: 0.34,
            });
          } else if (ev.shape === 'radial') {
            this.bursts.push({
              kind: 'radial',
              x: ev.x,
              y: ev.y,
              angle: 0,
              range: ev.range,
              spread: 0,
              color,
              glow,
              element: ev.element,
              age: 0,
              maxAge: ev.heavy ? 0.44 : 0.3,
            });
          } else if (ev.shape === 'aoe_cursor') {
            this.bursts.push({
              kind: 'aoe',
              x: ev.targetX,
              y: ev.targetY,
              angle: 0,
              range: ev.spread,
              spread: 0,
              color,
              glow,
              element: ev.element,
              age: 0,
              maxAge: 0.38,
            });
          }

          if (ev.heavy) {
            if (this.enableHitStop && !this.reducedMotion) {
              this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.05);
            }
            if (this.enableShake) {
              this.triggerShake(
                3.8,
                0.18,
                Math.cos(ev.aimAngle) * 2.8,
                Math.sin(ev.aimAngle) * 2.8,
              );
            }
          }
          break;
        }

        case 'auto_attack': {
          const elCol = ev.element === 'physical' ? 0xe2e8f0 : elementColor(ev.element);
          if (ev.kind === 'melee') {
            const useBlood = (ev.cleave || ev.crit) && Boolean(this.sprites.vfxBloodCleave);
            const slashTex = useBlood ? this.sprites.vfxBloodCleave : this.sprites.vfxSteelSlash;
            if (slashTex) {
              const reach = Math.max(46, ev.range * 0.96);
              const sc = (reach * (ev.cleave ? 1.18 : 0.92)) / Math.max(1, slashTex.width);
              this.spawnSpriteVfx(slashTex, {
                x: ev.x + Math.cos(ev.angle) * 20,
                y: ev.y - 4 + Math.sin(ev.angle) * 20,
                rotation: ev.angle,
                tint: !useBlood && ev.element !== 'physical' ? elCol : 0xffffff,
                startScaleX: sc * 0.78,
                endScaleX: sc * 1.08,
                maxAge: 0.22,
                additive: !useBlood,
              });
            } else {
              this.bursts.push({
                kind: 'slash',
                x: ev.x,
                y: ev.y - 4,
                angle: ev.angle,
                range: Math.max(46, ev.range * 0.96),
                spread: ev.cleave ? 1.08 : 0.78,
                color: elCol,
                glow: ev.crit ? 0xfef08a : 0xffffff,
                element: ev.element,
                age: 0,
                maxAge: 0.22,
              });
            }
          } else {
            this.bursts.push({
              kind: 'muzzle',
              x: ev.x + Math.cos(ev.angle) * 14,
              y: ev.y - 6 + Math.sin(ev.angle) * 14,
              angle: ev.angle,
              range: 14,
              spread: 0,
              color: elCol,
              glow: 0xffffff,
              element: ev.element,
              age: 0,
              maxAge: 0.11,
            });
          }
          break;
        }

        case 'monster_wave_fired': {
          const wCol =
            ev.element === 'death'
              ? 0x7e22ce
              : ev.element === 'earth'
                ? 0x4ade80
                : ev.element === 'energy'
                  ? 0x38bdf8
                  : 0xf26419;
          const wGlow =
            ev.element === 'death'
              ? 0xe9d5ff
              : ev.element === 'earth'
                ? 0xbef264
                : ev.element === 'energy'
                  ? 0xe0f2fe
                  : 0xffe066;
          if (ev.element === 'energy' && this.sprites.vfxLightningBolt) {
            const baseW = Math.max(1, this.sprites.vfxLightningBolt.width);
            for (let ray = -1; ray <= 1; ray++) {
              const a = ev.angle + ray * ev.spread * 0.55;
              this.spawnSpriteVfx(this.sprites.vfxLightningBolt, {
                x: ev.x,
                y: ev.y,
                anchorX: 0.05,
                anchorY: 0.5,
                rotation: a,
                startScaleX: (ev.range / baseW) * 0.88,
                startScaleY: 0.55,
                endScaleX: (ev.range / baseW) * 1.05,
                endScaleY: 0.7,
                maxAge: 0.34,
                additive: true,
              });
            }
          } else {
            const waveTex =
              ev.element === 'death' && this.sprites.vfxDeathSkull
                ? this.sprites.vfxDeathSkull
                : ev.element === 'earth' && this.sprites.vfxPoisonCloud
                  ? this.sprites.vfxPoisonCloud
                  : this.sprites.vfxFirePlume;
            if (waveTex) {
              const isOpaque = waveTex === this.sprites.vfxDeathSkull || waveTex === this.sprites.vfxPoisonCloud;
              const sc = (waveTex === this.sprites.vfxDeathSkull ? 46 : 64) / Math.max(1, waveTex.width);
              for (let i = 0; i < 6; i++) {
                const frac = (i + 0.5) / 6;
                const a = ev.angle + (frac - 0.5) * ev.spread * 1.6;
                const dist = ev.range * (0.35 + (i % 3) * 0.24);
                this.spawnSpriteVfx(waveTex, {
                  x: ev.x + Math.cos(a) * (dist * 0.35),
                  y: ev.y + Math.sin(a) * (dist * 0.35),
                  vx: Math.cos(a) * (dist * 2.0),
                  vy: Math.sin(a) * (dist * 2.0) - (isOpaque ? 4 : 12),
                  rotation: isOpaque ? 0 : a + Math.PI / 2,
                  startScaleX: sc * 0.62,
                  endScaleX: sc * 1.18,
                  maxAge: 0.4,
                  additive: !isOpaque,
                });
              }
            }
          }
          this.bursts.push({
            kind: 'cone',
            x: ev.x,
            y: ev.y,
            angle: ev.angle,
            range: ev.range,
            spread: ev.spread,
            color: wCol,
            glow: wGlow,
            element: ev.element,
            age: 0,
            maxAge: 0.38,
          });
          if (this.enableShake) {
            this.triggerShake(3.2, 0.16, Math.cos(ev.angle) * 2.4, Math.sin(ev.angle) * 2.4);
          }
          break;
        }

        case 'monster_vanished': {
          this.spawnParticles(ev.x, ev.y - 6, 14, 0x6b21a8, 0xc084fc, 85, 'puff');
          this.spawnParticles(ev.toX, ev.toY - 6, 6, 0x4c1d95, 0xa855f7, 45, 'puff');
          break;
        }

        case 'monster_killed': {
          const bloodCol =
            ev.bloodType === 'green' ? 0x65a30d : ev.bloodType === 'fire' ? 0xf97316 : 0xdc2626;
          const bloodHi =
            ev.bloodType === 'green' ? 0xbef264 : ev.bloodType === 'fire' ? 0xfef08a : 0xfca5a5;
          this.spawnParticles(ev.x, ev.y - 6, ev.isBoss ? 36 : 14, bloodCol, bloodHi, ev.isBoss ? 175 : 105, 'dot');
          if (ev.isBoss) {
            if (this.enableHitStop) this.hitStopRemaining = 0.065;
            if (this.enableShake) this.triggerShake(7.5, 0.36);
          }
          break;
        }

        case 'damage_dealt':
          if (ev.immune) {
            this.spawnFloatingText(
              ev.invulnerable ? 'INVULNERABLE' : 'IMMUNE',
              ev.x,
              ev.y - 34,
              ev.invulnerable ? '#FACC15' : '#9CA3AF',
              ev.invulnerable ? 10 : 9,
              0.75,
            );
          } else if (ev.manaAbsorbed) {
            this.spawnFloatingText(`-${ev.amount}`, ev.x, ev.y - 32, '#60A5FA', 11, 0.78);
            this.spawnParticles(ev.x, ev.y - 6, 7, 0x3b82f6, 0xbae6fd, 85, 'spark');
          } else if (ev.target === 'player') {
            this.spawnFloatingText(`-${ev.amount}`, ev.x, ev.y - 34, '#FF4D4D', 12, 0.85, 1.35);
            this.spawnParticles(ev.x, ev.y - 6, 9, 0xdc2626, 0xfca5a5, 105, 'dot');
            if (this.enableShake) {
              this.triggerShake(Math.min(6, 2.4 + ev.amount / 35), 0.14);
            }
          } else {
            const hex =
              ev.crit
                ? '#FACC15'
                : ev.element === 'fire'
                  ? '#F97316'
                  : ev.element === 'ice'
                    ? '#38BDF8'
                    : ev.element === 'holy'
                      ? '#FEF08A'
                      : ev.element === 'energy'
                        ? '#C084FC'
                        : ev.element === 'death'
                          ? '#D8B4FE'
                          : ev.element === 'earth'
                            ? '#4ADE80'
                            : '#F8FAFC';
            this.spawnFloatingText(
              ev.crit ? `CRIT ${ev.amount}!` : `${ev.amount}`,
              ev.x + (Math.random() - 0.5) * 14,
              ev.y - (ev.crit ? 40 : 34),
              hex,
              ev.crit ? 15 : 10,
              ev.crit ? 0.92 : 0.72,
              ev.crit ? 1.6 : 1.32,
            );
            const pCol = ev.element === 'physical' ? 0xdc2626 : elementColor(ev.element);
            const pHi = ev.crit ? 0xfef08a : 0xffffff;
            this.spawnParticles(
              ev.x,
              ev.y - 8,
              ev.crit ? 16 : 6,
              pCol,
              pHi,
              ev.crit ? 155 : 90,
              ev.element === 'physical' ? 'dot' : 'spark',
            );
            if (ev.element === 'earth' && this.sprites.vfxPoisonCloud) {
              const psc = 30 / Math.max(1, this.sprites.vfxPoisonCloud.width);
              this.spawnSpriteVfx(this.sprites.vfxPoisonCloud, {
                x: ev.x,
                y: ev.y - 6,
                startScaleX: psc * 0.7,
                endScaleX: psc * 1.25,
                maxAge: 0.28,
                additive: false,
              });
            }
            if (ev.crit) {
              // Rate-limited 16ms crit micro-punch (260ms ICD prevents multi-projectile Paladin volley stutter!)
              const nowMs = performance.now();
              if (this.enableHitStop && !this.reducedMotion && nowMs - this.lastCritHitStopMs >= 260) {
                this.lastCritHitStopMs = nowMs;
                this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.016);
              }
              if (this.enableShake) this.triggerShake(3.6, 0.12);
            }
          }
          break;

        case 'heal':
          this.spawnFloatingText(`+${ev.amount}`, ev.x, ev.y - 34, '#4ADE80', 11, 0.8, 1.25);
          this.spawnParticles(ev.x, ev.y - 4, 6, 0x22c55e, 0xbbf7d0, 52, 'spark');
          break;

        case 'potion_used':
          if (ev.kind === 'mp') {
            this.spawnFloatingText(`+${ev.amount} MP`, ev.x, ev.y - 34, '#60A5FA', 10, 0.8, 1.22);
            this.spawnParticles(ev.x, ev.y - 4, 6, 0x3b82f6, 0xbfdbfe, 52, 'spark');
          }
          break;

        case 'shield_blocked':
          if (this.sprites.vfxShieldSpark) {
            const sc = 40 / Math.max(1, this.sprites.vfxShieldSpark.width);
            this.spawnSpriteVfx(this.sprites.vfxShieldSpark, {
              x: ev.x,
              y: ev.y - 8,
              tint: 0x93c5fd,
              rotation: Math.random() * Math.PI,
              startScaleX: sc * 0.65,
              endScaleX: sc * 1.15,
              maxAge: 0.28,
              additive: true,
            });
          } else {
            this.bursts.push({
              kind: 'poff',
              x: ev.x,
              y: ev.y - 8,
              angle: 0,
              range: 20,
              spread: 0,
              color: 0x60a5fa,
              glow: 0xe0f2fe,
              age: 0,
              maxAge: 0.36,
            });
          }
          this.spawnParticles(ev.x, ev.y - 8, 5, 0x93c5fd, 0xe0f2fe, 55, 'puff');
          break;

        case 'armor_spark':
          if (this.sprites.vfxShieldSpark) {
            const sc = 36 / Math.max(1, this.sprites.vfxShieldSpark.width);
            this.spawnSpriteVfx(this.sprites.vfxShieldSpark, {
              x: ev.x,
              y: ev.y - 8,
              rotation: Math.random() * Math.PI,
              startScaleX: sc * 0.6,
              endScaleX: sc * 1.1,
              maxAge: 0.24,
              additive: true,
            });
          } else {
            this.bursts.push({
              kind: 'spark',
              x: ev.x,
              y: ev.y - 8,
              angle: 0,
              range: 20,
              spread: 0,
              color: 0xfbbf24,
              glow: 0xfef08a,
              age: 0,
              maxAge: 0.28,
            });
          }
          break;

        case 'shield_broken':
          if (this.sprites.vfxShieldSpark) {
            const sc = 72 / Math.max(1, this.sprites.vfxShieldSpark.width);
            for (const dir of [-1, 1]) {
              this.spawnSpriteVfx(this.sprites.vfxShieldSpark, {
                x: ev.x,
                y: ev.y - 6,
                tint: 0xd9534f,
                spin: dir * 6,
                startScaleX: sc * 0.65,
                endScaleX: sc * 1.25,
                maxAge: 0.42,
                additive: true,
              });
            }
          }
          this.bursts.push({
            kind: 'shield_break',
            x: ev.x,
            y: ev.y - 6,
            angle: 0,
            range: 38,
            spread: 0,
            color: 0xef4444,
            glow: 0xfef08a,
            age: 0,
            maxAge: 0.5,
          });
          this.spawnParticles(ev.x, ev.y - 6, 16, 0xef4444, 0xfef08a, 145, 'spark');
          this.spawnFloatingText('SHIELD BREAK!', ev.x, ev.y - 42, '#EF4444', 12, 1.05, 1.45);
          this.shieldBreakBadgeTimer = 0.95;
          if (this.enableHitStop && !this.reducedMotion) {
            this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.048);
          }
          if (this.enableShake) {
            this.triggerShake(5.5, 0.22);
          }
          break;

        case 'magic_shield_shattered':
          if (this.sprites.vfxShieldSpark) {
            const sc = 72 / Math.max(1, this.sprites.vfxShieldSpark.width);
            for (const dir of [-1, 1]) {
              this.spawnSpriteVfx(this.sprites.vfxShieldSpark, {
                x: ev.x,
                y: ev.y - 4,
                tint: 0x7dd3fc,
                spin: dir * 6,
                startScaleX: sc * 0.65,
                endScaleX: sc * 1.25,
                maxAge: 0.42,
                additive: true,
              });
            }
          }
          this.bursts.push({
            kind: 'magic_shatter',
            x: ev.x,
            y: ev.y - 4,
            angle: 0,
            range: 42,
            spread: 0,
            color: 0x3b82f6,
            glow: 0xbae6fd,
            age: 0,
            maxAge: 0.45,
          });
          this.spawnFloatingText('SHIELD SHATTERED!', ev.x, ev.y - 38, '#60A5FA', 11, 1.1);
          break;

        case 'mana_drained':
          this.spawnFloatingText(`-${ev.amount} MP DRAIN`, ev.x, ev.y - 26, '#A855F7', 10, 0.9);
          this.bursts.push({
            kind: 'magic_shatter',
            x: ev.x,
            y: ev.y - 4,
            angle: 0,
            range: 28,
            spread: 0,
            color: 0x9333ea,
            glow: 0xe9d5ff,
            age: 0,
            maxAge: 0.35,
          });
          break;

        case 'loot_collected':
          this.spawnFloatingText(
            ev.isRare ? `★ ${ev.label}` : `+${ev.label}`,
            ev.x,
            ev.y - 18,
            ev.isRare ? '#F0C75E' : '#86EFAC',
            ev.isRare ? 11 : 9,
            ev.isRare ? 1.2 : 0.7,
          );
          break;

        case 'cast_failed':
          this.spawnFloatingText(
            ev.label,
            ev.x,
            ev.y - 36,
            ev.reason === 'no_mana' ? '#60A5FA' : ev.reason === 'guarded' ? '#CBD5E1' : '#F87171',
            10,
            0.75,
          );
          break;

        case 'prop_destroyed': {
          this.spawnParticles(ev.x, ev.y - 4, 14, 0x8b5a2b, 0xd97706, 120, 'dot');
          this.spawnParticles(ev.x, ev.y - 4, 6, 0x475569, 0xe2e8f0, 95, 'spark');
          break;
        }

        case 'prop_activated': {
          const isCurse = ev.kind === 'cursed_chest';
          const col = isCurse ? 0xef4444 : ev.kind === 'shrine_mana' ? 0x38bdf8 : ev.kind === 'shrine_fury' ? 0xf97316 : 0x4ade80;
          const hex = isCurse ? '#FCA5A5' : ev.kind === 'shrine_mana' ? '#7DD3FC' : ev.kind === 'shrine_fury' ? '#FDBA74' : '#86EFAC';
          this.spawnFloatingText(ev.label, ev.x, ev.y - 34, hex, 12, 1.3, 1.28);
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: isCurse ? 72 : 58,
            spread: 0,
            color: col,
            glow: 0xfef08a,
            age: 0,
            maxAge: 0.5,
          });
          this.spawnParticles(ev.x, ev.y - 6, 16, col, 0xfef08a, 120, 'spark');
          if (isCurse && this.enableShake) this.triggerShake(4.5, 0.22);
          break;
        }

        case 'cursed_chest_unlocked': {
          this.spawnFloatingText('STRONGBOX UNLOCKED', ev.x, ev.y - 42, '#E4D5BC', 13, 1.5, 1.35);
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: 96,
            spread: 0,
            color: 0xd4a857,
            glow: 0xebe1cd,
            age: 0,
            maxAge: 0.65,
          });
          this.spawnParticles(ev.x, ev.y - 6, 26, 0xd4a857, 0xebe1cd, 155, 'spark');
          if (this.enableShake) this.triggerShake(4.2, 0.2);
          break;
        }

        case 'tombstone_resolved': {
          const isConsecrate = ev.choice === 'consecrate';
          const col = isConsecrate ? 0xd4a857 : 0xde8747;
          this.spawnFloatingText(
            isConsecrate ? 'GRAVE CONSECRATED (+1 KARMA)' : 'GRAVE PLUNDERED',
            ev.x,
            ev.y - 46,
            isConsecrate ? '#E4D5BC' : '#E89B62',
            12,
            1.6,
            1.35,
          );
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: 92,
            spread: 0,
            color: col,
            glow: 0xffffff,
            age: 0,
            maxAge: 0.65,
          });
          this.spawnParticles(ev.x, ev.y - 8, 24, col, 0xebe1cd, 130, 'spark');
          break;
        }

        case 'keystone_proc': {
          const col = Number.parseInt(ev.colorHex.replace('#', ''), 16) || 0xd4a857;
          this.spawnFloatingText(ev.name, ev.x, ev.y - 42, ev.colorHex, 12, 1.15, 1.4);
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: ev.range ?? 80,
            spread: 0,
            color: col,
            glow: 0xfef08a,
            age: 0,
            maxAge: 0.42,
          });
          this.spawnParticles(ev.x, ev.y - 6, 18, col, 0xfef08a, 145, 'spark');
          if (this.enableShake) this.triggerShake(3.6, 0.14);
          break;
        }

        case 'elite_spawned': {
          const col =
            ev.affix === 'vampiric'
              ? 0xef4444
              : ev.affix === 'molten'
                ? 0xf97316
                : ev.affix === 'hasted'
                  ? 0x38bdf8
                  : 0xc084fc;
          const hex =
            ev.affix === 'vampiric'
              ? '#FCA5A5'
              : ev.affix === 'molten'
                ? '#FDBA74'
                : ev.affix === 'hasted'
                  ? '#7DD3FC'
                  : '#E9D5FF';
          this.spawnFloatingText(`★ ${ev.name}`, ev.x, ev.y - 44, hex, 12, 1.5, 1.3);
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: 64,
            spread: 0,
            color: col,
            glow: 0xffffff,
            age: 0,
            maxAge: 0.55,
          });
          this.spawnParticles(ev.x, ev.y - 8, 18, col, 0xfef08a, 120, 'spark');
          break;
        }

        case 'boss_phase2': {
          this.spawnFloatingText('★ PHASE II — ENRAGED! ★', ev.x, ev.y - 78, '#FEF08A', 15, 2.0, 1.45);
          if (this.sprites.vfxCastSigil) {
            const sc = 180 / Math.max(1, this.sprites.vfxCastSigil.width);
            this.spawnSpriteVfx(this.sprites.vfxCastSigil, {
              x: ev.x,
              y: ev.y + 8,
              tint: 0xdc2626,
              startScaleX: sc * 0.4,
              startScaleY: sc * 0.22,
              endScaleX: sc * 1.15,
              endScaleY: sc * 0.62,
              spin: 3.2,
              maxAge: 0.85,
              additive: true,
              toGround: true,
            });
          }
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: 148,
            spread: 0,
            color: 0xdc2626,
            glow: 0xfef08a,
            age: 0,
            maxAge: 0.78,
          });
          this.spawnParticles(ev.x, ev.y - 12, 38, 0xef4444, 0xfef08a, 195, 'spark');
          if (this.enableHitStop && !this.reducedMotion) {
            this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.055);
          }
          if (this.enableShake) this.triggerShake(7.2, 0.36);
          break;
        }

        case 'boss_pattern_fired': {
          const callout =
            ev.pattern === 'cross_beams'
              ? 'CROSS-INFERNO!'
              : ev.pattern === 'death_ring'
                ? 'RING OF DEATH!'
                : ev.pattern === 'magma_salvo'
                  ? 'MAGMA SALVO!'
                  : 'STEP INSIDE SAFE RING!';
          const col =
            ev.pattern === 'death_ring'
              ? '#E879F9'
              : ev.pattern === 'safe_nova'
                ? '#4ADE80'
                : '#FDE047';
          this.spawnFloatingText(callout, ev.x, ev.y - 68, col, 13, 1.5, 1.38);
          this.spawnParticles(
            ev.x,
            ev.y - 10,
            20,
            ev.element === 'death' ? 0x9333ea : 0xf97316,
            0xfef08a,
            140,
            'spark',
          );
          if (this.enableShake) this.triggerShake(3.8, 0.18);
          break;
        }

        case 'molten_explosion': {
          const elem = ev.element ?? 'fire';
          const isDeath = elem === 'death';
          const mainCol = isDeath ? 0x9333ea : 0xf97316;
          const glowCol = isDeath ? 0xe9d5ff : 0xfef08a;
          const hShape = ev.shape ?? 'circle';

          if (hShape === 'beam') {
            const ang = ev.angle ?? 0;
            const len = ev.length ?? 280;
            const startOff = ev.startOffset ?? 28;
            const ux = Math.cos(ang);
            const uy = Math.sin(ang);
            this.bursts.push({
              kind: 'beam',
              x: ev.x + ux * startOff,
              y: ev.y + uy * startOff,
              angle: ang,
              range: Math.max(40, len - startOff),
              spread: Math.max(22, ev.radius * 0.72),
              color: mainCol,
              glow: glowCol,
              element: elem,
              age: 0,
              maxAge: 0.42,
            });
            const steps = 6;
            for (let s = 0; s < steps; s++) {
              const d = startOff + ((len - startOff) * (s + 0.5)) / steps;
              const bx = ev.x + ux * d;
              const by = ev.y + uy * d;
              this.spawnParticles(bx, by - 4, 6, mainCol, glowCol, 120, 'spark');
              if (!isDeath && this.sprites.vfxFirePlume) {
                const sc = 56 / Math.max(1, this.sprites.vfxFirePlume.width);
                this.spawnSpriteVfx(this.sprites.vfxFirePlume, {
                  x: bx,
                  y: by,
                  vx: ux * 45,
                  vy: uy * 45 - 14,
                  rotation: ang + Math.PI / 2,
                  startScaleX: sc * 0.55,
                  endScaleX: sc * 1.05,
                  maxAge: 0.36,
                  additive: true,
                });
              }
            }
          } else if (hShape === 'donut' || hShape === 'safe_nova') {
            // Detonate strictly along the lethal outer ring — NEVER fill the safe center with orange fire!
            const ringR = ((ev.innerRadius ?? ev.radius * 0.52) + ev.radius) * 0.5;
            const nodeCount = 10;
            for (let k = 0; k < nodeCount; k++) {
              const a = (k * Math.PI * 2) / nodeCount;
              const rx = ev.x + Math.cos(a) * ringR;
              const ry = ev.y + Math.sin(a) * ringR;
              this.spawnParticles(rx, ry - 4, 5, mainCol, glowCol, 130, 'spark');
              const plumeTex = isDeath ? this.sprites.vfxDeathSkull : this.sprites.vfxFirePlume;
              if (plumeTex) {
                const sc = 52 / Math.max(1, plumeTex.width);
                this.spawnSpriteVfx(plumeTex, {
                  x: rx,
                  y: ry,
                  vx: Math.cos(a) * 55,
                  vy: Math.sin(a) * 55 - 16,
                  rotation: isDeath ? 0 : a + Math.PI / 2,
                  startScaleX: sc * 0.52,
                  endScaleX: sc * 1.08,
                  maxAge: 0.42,
                  additive: !isDeath,
                });
              }
            }
            this.bursts.push({
              kind: 'shield_break',
              x: ev.x,
              y: ev.y,
              angle: 0,
              range: ev.radius,
              spread: 0,
              color: mainCol,
              glow: glowCol,
              element: elem,
              age: 0,
              maxAge: 0.46,
            });
          } else {
            if (this.sprites.vfxFirePlume && !isDeath) {
              const sc = 68 / Math.max(1, this.sprites.vfxFirePlume.width);
              for (let k = 0; k < 6; k++) {
                const a = (k * Math.PI * 2) / 6;
                this.spawnSpriteVfx(this.sprites.vfxFirePlume, {
                  x: ev.x + Math.cos(a) * 14,
                  y: ev.y + Math.sin(a) * 14,
                  vx: Math.cos(a) * 165,
                  vy: Math.sin(a) * 165 - 18,
                  rotation: a + Math.PI / 2,
                  startScaleX: sc * 0.58,
                  endScaleX: sc * 1.18,
                  maxAge: 0.42,
                  additive: true,
                });
              }
            }
            this.bursts.push({
              kind: 'radial',
              x: ev.x,
              y: ev.y,
              angle: 0,
              range: ev.radius,
              spread: 0,
              color: mainCol,
              glow: glowCol,
              element: elem,
              age: 0,
              maxAge: 0.45,
            });
            this.spawnParticles(ev.x, ev.y - 6, 26, mainCol, glowCol, 165, 'spark');
          }
          if (this.enableShake) this.triggerShake(4.8, 0.2);
          break;
        }

        case 'ring_swapped': {
          this.spawnFloatingText(ev.label, ev.x, ev.y - 36, '#D4A857', 10, 0.95, 1.2);
          this.spawnParticles(ev.x, ev.y - 8, 8, 0xd4a857, 0xebe1cd, 65, 'spark');
          break;
        }

        case 'waygate_opened': {
          this.spawnFloatingText('CRACKED WAYGATE OPENED', ev.x, ev.y - 44, '#7BA7CF', 12, 1.8, 1.3);
          this.bursts.push({
            kind: 'radial',
            x: ev.x,
            y: ev.y,
            angle: 0,
            range: 84,
            spread: 0,
            color: 0x38bdf8,
            glow: 0xfef08a,
            age: 0,
            maxAge: 0.7,
          });
          this.spawnParticles(ev.x, ev.y - 6, 22, 0x38bdf8, 0xfef08a, 120, 'spark');
          break;
        }

        case 'wave_surge': {
          this.spawnFloatingText(`⚡ ${ev.label}`, ev.x, ev.y - 54, '#FCA5A5', 13, 1.6, 1.35);
          if (this.enableShake) this.triggerShake(3.2, 0.18);
          break;
        }

        case 'level_up': {
          const px = this.playerSprite?.x ?? this.cameraX;
          const py = this.playerSprite?.y ?? this.cameraY;
          this.spawnFloatingText(`★ LEVEL ${ev.level}! ★`, px, py - 52, '#FEF08A', 13, 1.45);
          if (this.sprites.vfxCastSigil) {
            const sc = 128 / Math.max(1, this.sprites.vfxCastSigil.width);
            this.spawnSpriteVfx(this.sprites.vfxCastSigil, {
              x: px,
              y: py + 6,
              tint: 0xfacc15,
              startScaleX: sc * 0.65,
              endScaleX: sc * 1.35,
              spin: 4.2,
              maxAge: 0.9,
              additive: true,
              toGround: true,
            });
          }
          this.bursts.push({
            kind: 'radial',
            x: px,
            y: py,
            angle: 0,
            range: 95,
            spread: 0,
            color: 0xf0c75e,
            glow: 0xfef9c3,
            age: 0,
            maxAge: 0.65,
          });
          break;
        }
      }
    }
  }

  render(sim: GameSimulation, frameDt: number): void {
    if (this.destroyed) return;

    const floorKey = `${sim.floor.id}_${sim.floor.floorNumber}`;
    if (floorKey !== this.currentFloorKey) {
      this.buildMapLayers(sim);
    }

    // Responsive tactical zoom: give mobile landscape (height < 520px) a generous arena field of view!
    const sh = this.app.screen.height;
    this.zoom = sh < 500 ? 1.16 : sh < 680 ? 1.38 : 1.65;

    // Smooth camera follow + cleanly clamped inside dungeon walls (zero black void outside borders!)
    const lerp = Math.min(1, frameDt * 9);
    this.cameraX += (sim.player.x - this.cameraX) * lerp;
    this.cameraY += (sim.player.y - this.cameraY) * lerp;

    const halfViewW = (this.app.screen.width * 0.5) / this.zoom;
    const halfViewH = (this.app.screen.height * 0.5) / this.zoom;
    const mapW = sim.map.widthPx;
    const mapH = sim.map.heightPx;
    if (mapW > halfViewW * 2) {
      this.cameraX = Math.max(halfViewW, Math.min(mapW - halfViewW, this.cameraX));
    } else {
      this.cameraX = mapW * 0.5;
    }
    if (mapH > halfViewH * 2) {
      this.cameraY = Math.max(halfViewH, Math.min(mapH - halfViewH, this.cameraY));
    } else {
      this.cameraY = mapH * 0.5;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - frameDt);
      const decay = Math.pow(this.shakeTime / Math.max(0.01, this.shakeDuration), 1.4);
      shakeX = this.shakeKickX * decay + (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
      shakeY = this.shakeKickY * decay + (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
    }

    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.x = this.app.screen.width * 0.5 - this.cameraX * this.zoom + shakeX;
    this.worldRoot.y = this.app.screen.height * 0.5 - this.cameraY * this.zoom + shakeY;

    // 1. Render corpses, blood pools, and ground fields
    this.renderDecals(sim);

    // 2. Render Dragon telegraphs & RO rotating cast circles
    this.renderTelegraphsAndCastCircles(sim, frameDt);

    // 3. Render Player & Monsters (Y-sorted with 2.5D oblique walls & braziers!)
    this.renderEntities(sim, frameDt);

    // 4. Render Magic Walls, Loot Drops, Projectiles, and Combat VFX bursts
    this.renderTempWalls(sim);
    this.renderLootDrops(sim);
    this.renderProjectiles(sim);
    this.renderSpriteVfx(frameDt);
    this.renderBursts(frameDt, sim);
    this.renderFloatingTexts(frameDt);

    // 5. Render Dynamic Dungeon Darkness + Flickering Torches + utevo lux
    this.renderLighting(sim);

    // 6. Render Screen-Space Golden Sanctuary Guide / Blood Seal Edge Beacons (above darkness!)
    this.renderObjectiveBeacons(sim);
  }

  private renderDecals(sim: GameSimulation): void {
    const g = this.decalGraphics;
    g.clear();

    const activeCorpseIds = new Set<number>();

    // Two-stage fallen monster corpses: Stage 1 = fallen darkened monster sprite in blood/venom pool; Stage 2 = AI skeletal remains!
    for (const c of sim.corpses) {
      activeCorpseIds.add(c.id);
      const progress = c.age / c.maxAge;
      const alpha = progress > 0.82 ? (1 - progress) / 0.18 : 0.92;
      const poolColor =
        c.bloodType === 'green' ? 0x3f6e28 : c.bloodType === 'fire' ? 0x7c2d12 : 0x6b141a;
      const poolHi =
        c.bloodType === 'green' ? 0x65a30d : c.bloodType === 'fire' ? 0xc2410c : 0x991b1b;
      const isBoss =
        c.monsterDefId === 'cinderlord' ||
        c.monsterDefId === 'arch_lich' ||
        c.monsterDefId === 'pyre_wyrm' ||
        c.monsterDefId === 'abyssal_overlord';
      const isLarge =
        isBoss ||
        c.monsterDefId === 'dragon' ||
        c.monsterDefId === 'giant_spider' ||
        c.monsterDefId === 'venom_wyvern' ||
        c.monsterDefId === 'magma_elemental' ||
        c.monsterDefId === 'hellhound' ||
        c.monsterDefId === 'cyclops';

      // Organic multi-drop blood/venom splatter on the flagstones
      const rx = isLarge ? 24 : 14;
      const ry = isLarge ? 14 : 8.5;
      g.ellipse(c.x, c.y + 4, rx, ry);
      g.fill({ color: poolColor, alpha: alpha * 0.6 });
      g.ellipse(c.x - rx * 0.35, c.y + 7, rx * 0.45, ry * 0.4);
      g.ellipse(c.x + rx * 0.45, c.y + 2, rx * 0.32, ry * 0.35);
      g.fill({ color: poolHi, alpha: alpha * 0.45 });

      const desiredStage: 'fresh' | 'bones' = progress < 0.48 ? 'fresh' : 'bones';
      let entry = this.corpseSprites.get(c.id);
      if (!entry) {
        const tex = this.getMonsterTexture(c.monsterDefId);
        const s = new Sprite(tex);
        s.anchor.set(0.5, 0.55);
        this.corpseLayer.addChild(s);
        entry = { sprite: s, stage: 'fresh' };
        this.corpseSprites.set(c.id, entry);
      }

      if (entry.stage !== desiredStage) {
        entry.stage = desiredStage;
        if (desiredStage === 'bones') {
          const decayedTex = this.getDecayedCorpseTexture(c.monsterDefId);
          if (decayedTex) entry.sprite.texture = decayedTex;
        }
      }

      const s = entry.sprite;
      s.x = c.x;
      s.y = c.y + 2;
      s.alpha = alpha;

      if (entry.stage === 'fresh') {
        // Brief topple tween over first 0.22s so fallen monsters collapse cleanly!
        const fallT = Math.min(1, c.age / 0.22);
        const ease = 1 - Math.pow(1 - fallT, 2);
        const targetH = isBoss ? 74 : isLarge ? 52 : 34;
        const sc = targetH / Math.max(1, s.texture.height);
        const dir = c.id % 2 === 0 ? 1 : -1;
        s.scale.set(sc * dir, sc * (1 - 0.44 * ease));
        s.rotation = dir * 1.42 * ease;
        s.alpha = alpha * (0.95 - 0.33 * ease);
        s.tint = fallT < 0.35 ? 0xffffff : c.bloodType === 'green' ? 0x526b50 : 0x5d4a50;
      } else {
        const arch = this.getDecayedCorpseArchetype(c.monsterDefId);
        const targetH = isBoss ? 52 : isLarge ? 40 : 28;
        const sc = targetH / Math.max(1, s.texture.height);
        s.scale.set(sc * (c.id % 2 === 0 ? 1 : -1), sc);
        s.rotation = 0;
        s.alpha = alpha * 0.84;
        s.tint =
          arch === 'ash_embers' || arch === 'ectoplasm_shroud'
            ? 0xffffff
            : arch === 'beast_carcass'
              ? c.bloodType === 'green'
                ? 0xa2bc9e
                : 0xd6ccc2
              : 0xc5bcc0;
      }
    }

    for (const [id, entry] of this.corpseSprites) {
      if (!activeCorpseIds.has(id)) {
        this.corpseLayer.removeChild(entry.sprite);
        entry.sprite.destroy();
        this.corpseSprites.delete(id);
      }
    }

    // Hazardous monster & player Unique ground fields (Poison/Fire/Holy Ground/Caltrop Mines/Plague Trails!)
    const activeFieldIds = new Set<number>();
    for (const f of sim.groundFields) {
      const pulse = 0.9 + Math.sin(sim.elapsedTime * 6 + f.id) * 0.1;
      if (f.owner === 'player' && f.kind === 'holy_ground') {
        g.circle(f.x, f.y, f.radius * pulse);
        g.fill({ color: 0xfde047, alpha: 0.16 });
        g.stroke({ color: 0xfacc15, width: 1.8, alpha: 0.72 });
        g.circle(f.x, f.y, f.radius * 0.55);
        g.stroke({ color: 0xfef9c3, width: 1.0, alpha: 0.48 });
        continue;
      }
      if (f.owner === 'player' && f.kind === 'caltrop_mine') {
        const armed = f.remaining < 6.45;
        g.circle(f.x, f.y, f.radius * 0.78);
        g.fill({ color: armed ? 0xf59e0b : 0x78716c, alpha: armed ? 0.18 : 0.1 });
        g.stroke({ color: armed ? 0xfbbf24 : 0xa8a29e, width: 1.6, alpha: armed ? 0.8 : 0.5 });
        // Crisp 4-point iron caltrop spike glyph at center
        for (let spk = 0; spk < 4; spk++) {
          const sa = (spk * Math.PI) / 2 + Math.PI / 4;
          g.moveTo(f.x, f.y);
          g.lineTo(f.x + Math.cos(sa) * 9, f.y + Math.sin(sa) * 9);
        }
        g.stroke({ color: 0xfef3c7, width: 2.0, alpha: 0.9 });
        continue;
      }
      if (f.owner === 'player' && f.kind === 'plague_trail') {
        g.circle(f.x, f.y, f.radius * pulse);
        g.fill({ color: 0x22c55e, alpha: 0.16 });
        g.stroke({ color: 0x38bdf8, width: 1.6, alpha: 0.58 });
        continue;
      }
      activeFieldIds.add(f.id);
      const isFire = f.element === 'fire';
      const fTex = isFire ? this.sprites.vfxFirePlume : this.sprites.vfxPoisonCloud;
      if (fTex) {
        let sp = this.groundFieldSprites.get(f.id);
        if (!sp) {
          sp = new Sprite(fTex);
          sp.anchor.set(0.5);
          sp.blendMode = isFire ? 'add' : 'normal';
          this.corpseLayer.addChild(sp);
          this.groundFieldSprites.set(f.id, sp);
        }
        const diam = f.radius * 2.15 * pulse;
        sp.x = f.x;
        sp.y = f.y;
        sp.width = diam;
        sp.height = diam * (isFire ? 0.9 : 0.72);
        sp.rotation = isFire ? 0 : Math.sin(sim.elapsedTime * 0.9 + f.id) * 0.18;
        sp.alpha = isFire ? 0.78 : 0.74;
        g.circle(f.x, f.y, f.radius);
        g.stroke({ color: isFire ? 0xd95f1e : 0x627d48, width: 1.4, alpha: 0.42 });
      } else {
        const col = isFire ? 0xf26419 : 0x52b788;
        g.circle(f.x, f.y, f.radius * pulse);
        g.fill({ color: col, alpha: 0.26 });
        g.stroke({ color: col, width: 2, alpha: 0.72 });
      }
    }
    for (const [id, sp] of this.groundFieldSprites) {
      if (!activeFieldIds.has(id)) {
        this.corpseLayer.removeChild(sp);
        sp.destroy();
        this.groundFieldSprites.delete(id);
      }
    }

    // Rod of the Blighted Grove (Druid Unique): render summoned Blighted Treant minions!
    for (const tr of sim.minions) {
      const bob = Math.sin(sim.elapsedTime * 7 + tr.id) * 2;
      g.ellipse(tr.x, tr.y + 8, tr.radius * 0.9, tr.radius * 0.45);
      g.fill({ color: 0x090807, alpha: 0.55 });
      g.circle(tr.x, tr.y - 4 + bob, tr.radius);
      g.fill({ color: 0x2d4a22, alpha: 0.92 });
      g.stroke({ color: 0x16121a, width: 2.0, alpha: 0.95 });
      g.circle(tr.x, tr.y - 6 + bob, 5);
      g.fill({ color: 0xfbbf24, alpha: 0.95 });
      const hpFrac = Math.max(0, Math.min(1, tr.hp / Math.max(1, tr.maxHp)));
      g.rect(tr.x - 14, tr.y - 24, 28, 3);
      g.fill({ color: 0x111827, alpha: 0.85 });
      g.rect(tr.x - 14, tr.y - 24, Math.round(28 * hpFrac), 3);
      g.fill({ color: 0x84cc16, alpha: 0.95 });
    }
  }

  private renderTelegraphsAndCastCircles(sim: GameSimulation, dt: number): void {
    const g = this.telegraphGraphics;
    g.clear();

    // Double-or-Nothing Extraction Greed Altar: Shrinking Crimson Blood Ring!
    if (sim.greedAltar.active) {
      const ga = sim.greedAltar;
      const pulse = this.reducedMotion ? 0.9 : 0.72 + Math.sin(sim.elapsedTime * 14) * 0.28;
      const dist = Math.hypot(sim.player.x - ga.centerX, sim.player.y - ga.centerY);
      const outside = dist > ga.radius;

      // Translucent crimson aura band just outside the safe ring so boundary is unmistakable
      g.circle(ga.centerX, ga.centerY, ga.radius + 26);
      g.stroke({ color: 0x991b1b, width: 48, alpha: outside ? 0.34 : 0.16 });

      // Crisp inner safe zone fill + glowing crimson-gold perimeter
      g.circle(ga.centerX, ga.centerY, ga.radius);
      g.fill({ color: outside ? 0x7f1d1d : 0xd4a857, alpha: outside ? 0.12 : 0.05 });
      g.stroke({ color: outside ? 0xef4444 : 0xfbbf24, width: 3.4, alpha: 0.95 * pulse });
      g.circle(ga.centerX, ga.centerY, Math.max(12, ga.radius - 6));
      g.stroke({ color: 0xdc2626, width: 1.6, alpha: 0.85 * pulse });
    }

    // Optional Abyssal Breach Tear: Expanding Violet Void Ring!
    if (sim.breachEvent.active) {
      const be = sim.breachEvent;
      const pulse = this.reducedMotion ? 0.9 : 0.75 + Math.sin(sim.elapsedTime * 11) * 0.25;
      g.circle(be.centerX, be.centerY, be.radius);
      g.fill({ color: 0x6b21a8, alpha: 0.11 * pulse });
      g.stroke({ color: 0xe879f9, width: 3.2, alpha: 0.92 * pulse });
      g.circle(be.centerX, be.centerY, Math.max(18, be.radius - 8));
      g.stroke({ color: 0xa855f7, width: 1.5, alpha: 0.72 * pulse });
      // Central swirling rift core
      g.circle(be.centerX, be.centerY, 18 + Math.sin(sim.elapsedTime * 8) * 3);
      g.fill({ color: 0x3b0764, alpha: 0.55 });
      g.stroke({ color: 0xf0abfc, width: 2, alpha: 0.95 });
    }

    // Delayed Boss Phase II Arena Telegraphs & Molten Death Novas (exact-edge timing fills!)
    for (const h of sim.delayedHazards) {
      const progress = Math.max(0, Math.min(1, 1 - h.remaining / Math.max(0.05, h.duration)));
      const pulse = this.reducedMotion ? 0.9 : 0.72 + Math.sin(sim.elapsedTime * 22 + h.id) * 0.28;
      const shape = h.shape ?? 'circle';
      const dangerFill = h.element === 'death' ? 0x7e22ce : 0xdc2626;
      const dangerEdge = h.element === 'death' ? 0xe879f9 : 0xf97316;
      const chargeCol = h.element === 'death' ? 0xf5d0fe : 0xfef08a;

      if (shape === 'beam') {
        const ang = h.angle ?? 0;
        const len = h.length ?? h.radius;
        const hw = h.halfWidth ?? 18;
        const startOff = h.startOffset ?? 0;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const sx = h.x + ux * startOff;
        const sy = h.y + uy * startOff;
        const ex = h.x + ux * len;
        const ey = h.y + uy * len;
        const px = -uy;
        const py = ux;

        // Outer exact danger corridor
        g.moveTo(sx + px * hw, sy + py * hw);
        g.lineTo(ex + px * hw, ey + py * hw);
        g.lineTo(ex - px * hw, ey - py * hw);
        g.lineTo(sx - px * hw, sy - py * hw);
        g.closePath();
        g.fill({ color: dangerFill, alpha: 0.16 + progress * 0.22 });
        g.stroke({ color: dangerEdge, width: 2.2, alpha: 0.92 * pulse });

        // Inner charging edge sweeping outward to exact width at detonation!
        const chW = Math.max(2, hw * progress);
        g.moveTo(sx + px * chW, sy + py * chW);
        g.lineTo(ex + px * chW, ey + py * chW);
        g.lineTo(ex - px * chW, ey - py * chW);
        g.lineTo(sx - px * chW, sy - py * chW);
        g.closePath();
        g.fill({ color: chargeCol, alpha: 0.22 + progress * 0.28 });
        g.stroke({ color: chargeCol, width: 1.5, alpha: 0.95 });
      } else if (shape === 'donut') {
        const inner = h.innerRadius ?? 72;
        // Outer danger boundary + shaded danger band
        g.circle(h.x, h.y, h.radius);
        g.fill({ color: dangerFill, alpha: 0.14 + progress * 0.2 });
        g.stroke({ color: dangerEdge, width: 2.5, alpha: 0.92 * pulse });

        // Expanding detonation ring inside the donut band
        const sweepR = inner + (h.radius - inner) * progress;
        g.circle(h.x, h.y, sweepR);
        g.stroke({ color: chargeCol, width: 3, alpha: 0.95 });

        // Crystal-clear SAFE inner eye!
        g.circle(h.x, h.y, inner);
        g.fill({ color: 0x052e16, alpha: 0.42 });
        g.stroke({ color: 0x4ade80, width: 2.2, alpha: 0.92 });
      } else if (shape === 'safe_nova') {
        const safeR = h.innerRadius ?? 96;
        // Outer lethal arena blast
        g.circle(h.x, h.y, h.radius);
        g.fill({ color: dangerFill, alpha: 0.12 + progress * 0.2 });
        g.stroke({ color: dangerEdge, width: 2.5, alpha: 0.85 * pulse });

        // Inward-collapsing shockwave ring racing toward the safe sanctuary boundary!
        const collapseR = h.radius - (h.radius - safeR) * progress;
        g.circle(h.x, h.y, collapseR);
        g.stroke({ color: chargeCol, width: 3.2, alpha: 0.95 });

        // Gleaming Emerald-Gold SAFE Sanctuary Ring
        g.circle(h.x, h.y, safeR);
        g.fill({ color: 0x16a34a, alpha: 0.22 });
        g.stroke({ color: 0x86efac, width: 3, alpha: 0.96 });
      } else {
        // Default exact-edge radial circle (Magma Meteor / Molten Nova)
        g.circle(h.x, h.y, h.radius);
        g.fill({ color: dangerFill, alpha: 0.15 + progress * 0.24 });
        g.stroke({ color: dangerEdge, width: 2.5, alpha: 0.92 * pulse });
        g.circle(h.x, h.y, h.radius * progress);
        g.fill({ color: chargeCol, alpha: 0.22 + progress * 0.2 });
        g.stroke({ color: chargeCol, width: 1.6, alpha: 0.95 });
      }
    }

    // In-room Wave Surge Summon Rifts (0.85s occult violet portals before enemies emerge!)
    for (const rift of sim.summonRifts) {
      const prog = Math.max(0, Math.min(1, 1 - rift.remaining / Math.max(0.05, rift.duration)));
      const rad = 14 + prog * 14;
      g.circle(rift.x, rift.y, rad);
      g.fill({ color: 0x581c87, alpha: 0.22 + prog * 0.26 });
      g.stroke({ color: 0xe879f9, width: 2.2, alpha: 0.9 });
      g.circle(rift.x, rift.y, Math.max(3, rad * (1 - prog * 0.65)));
      g.stroke({ color: 0xfef08a, width: 1.4, alpha: 0.85 });
    }

    // Enemy telegraphs — ALL 9 monster attack types (incl. heavy melee anticipation!)
    for (const m of sim.monsters) {
      const t = m.telegraph;
      if (!t) continue;
      const progress = Math.max(0, Math.min(1, 1 - t.remaining / Math.max(0.01, t.duration)));

      if (t.kind === 'melee') {
        const startA = t.angle - 0.58;
        const endA = t.angle + 0.58;
        const reach = t.range + 12;
        g.moveTo(m.x, m.y);
        g.arc(m.x, m.y, reach, startA, endA);
        g.closePath();
        g.fill({ color: 0xdc2626, alpha: 0.14 + progress * 0.26 });
        g.stroke({ color: 0xf87171, width: 1.8, alpha: 0.88 });
        g.moveTo(m.x, m.y);
        g.arc(m.x, m.y, reach * progress, startA, endA);
        g.closePath();
        g.fill({ color: 0xfef08a, alpha: 0.24 });
      } else if (t.kind === 'fire_wave') {
        const startA = t.angle - t.spread;
        const endA = t.angle + t.spread;
        const fillCol =
          t.element === 'death'
            ? 0x7e22ce
            : t.element === 'earth'
              ? 0x16a34a
              : t.element === 'energy'
                ? 0x2563eb
                : 0xdc2626;
        const strokeCol =
          t.element === 'death'
            ? 0xc084fc
            : t.element === 'earth'
              ? 0x84cc16
              : t.element === 'energy'
                ? 0x38bdf8
                : 0xf97316;
        const edgeCol =
          t.element === 'death'
            ? 0xf5d0fe
            : t.element === 'earth'
              ? 0xd9f99d
              : t.element === 'energy'
                ? 0xe0f2fe
                : 0xffe066;

        g.moveTo(m.x, m.y);
        g.arc(m.x, m.y, t.range, startA, endA);
        g.closePath();
        g.fill({ color: fillCol, alpha: 0.16 + progress * 0.28 });
        g.stroke({ color: strokeCol, width: 2, alpha: 0.88 });

        // Inner charging wave edge so exact detonation timing is unmistakably readable
        g.moveTo(m.x, m.y);
        g.arc(m.x, m.y, t.range * progress, startA, endA);
        g.closePath();
        g.fill({ color: edgeCol, alpha: 0.2 });
      } else if (t.kind === 'poison_field') {
        const isFire = t.element === 'fire';
        const fCol = isFire ? 0xf26419 : 0x52b788;
        const sCol = isFire ? 0xfef08a : 0x84cc16;
        g.circle(t.targetX, t.targetY, t.spread);
        g.fill({ color: fCol, alpha: 0.14 + progress * 0.22 });
        g.stroke({ color: sCol, width: 2, alpha: 0.85 });
        // Filling detonation circle
        g.circle(t.targetX, t.targetY, t.spread * progress);
        g.fill({ color: sCol, alpha: 0.2 });
      } else if (t.kind === 'mana_drain') {
        g.moveTo(m.x, m.y - 6);
        g.lineTo(sim.player.x, sim.player.y - 6);
        g.stroke({ color: 0xa855f7, width: 1.5 + progress * 2.5, alpha: 0.45 + progress * 0.45 });
        g.circle(sim.player.x, sim.player.y, 22 * (1 - progress * 0.4));
        g.stroke({ color: 0xd8b4fe, width: 2, alpha: 0.85 });
      } else if (t.kind === 'life_drain') {
        // Vampire / Arch-Lich crimson life-siphon tether & filling danger ring
        g.moveTo(m.x, m.y - 6);
        g.lineTo(sim.player.x, sim.player.y - 6);
        g.stroke({ color: 0xef4444, width: 1.5 + progress * 3, alpha: 0.5 + progress * 0.45 });
        g.circle(sim.player.x, sim.player.y, 24);
        g.stroke({ color: 0xef4444, width: 1.6, alpha: 0.75 });
        g.circle(sim.player.x, sim.player.y, 24 * progress);
        g.fill({ color: 0xdc2626, alpha: 0.22 });
      } else if (t.kind === 'projectile') {
        // Aimed dashed sightline + glowing charging orb at monster
        const pCol = t.element === 'energy' ? 0xc084fc : t.element === 'physical' ? 0xfacc15 : 0xf97316;
        const segs = 7;
        const visRange = Math.min(t.range, 210);
        for (let k = 0; k < segs; k++) {
          const d0 = 16 + (k / segs) * visRange;
          const d1 = d0 + (visRange / segs) * 0.52;
          g.moveTo(m.x + Math.cos(t.angle) * d0, m.y - 6 + Math.sin(t.angle) * d0);
          g.lineTo(m.x + Math.cos(t.angle) * d1, m.y - 6 + Math.sin(t.angle) * d1);
        }
        g.stroke({ color: pCol, width: 1.6, alpha: 0.35 + progress * 0.55 });
        g.circle(m.x + Math.cos(t.angle) * 14, m.y - 6 + Math.sin(t.angle) * 14, 3 + progress * 5);
        g.fill({ color: pCol, alpha: 0.45 + progress * 0.5 });
      } else if (t.kind === 'summon') {
        // Expanding occult summoning ring beneath Necromancer / Arch-Lich / Overlord
        const r = m.radius + 10 + progress * 16;
        g.circle(m.x, m.y + 2, r);
        g.fill({ color: 0x581c87, alpha: 0.16 + progress * 0.16 });
        g.stroke({ color: 0xc084fc, width: 2, alpha: 0.85 });
        g.circle(m.x, m.y + 2, r * (1 - progress * 0.45));
        g.stroke({ color: 0xf5d0fe, width: 1.2, alpha: 0.7 });
      } else if (t.kind === 'invisibility_blink') {
        // Contracting smoke vortex signaling Shadow Warlock vanish
        const r = 28 * (1 - progress * 0.65);
        g.circle(m.x, m.y - 4, r);
        g.fill({ color: 0x3b0764, alpha: 0.28 + progress * 0.25 });
        g.stroke({ color: 0xa855f7, width: 2, alpha: 0.85 });
      } else if (t.kind === 'haste_burst') {
        const r = m.radius + 6 + progress * 12;
        g.ellipse(m.x, m.y + 6, r, r * 0.46);
        g.stroke({ color: 0xfbbf24, width: 2, alpha: 0.85 });
      }
    }

    // Ragnarok Online rotating arcane magic cast circles!
    for (let i = this.castCircles.length - 1; i >= 0; i--) {
      const c = this.castCircles[i]!;
      c.age += dt;
      if (c.age >= c.maxAge) {
        this.castCircles.splice(i, 1);
        continue;
      }
      const p = c.age / c.maxAge;
      const alpha = (1 - p) * 0.85;
      const rad = c.radius * (0.85 + p * 0.3);
      const rot = c.age * 5.2;

      g.circle(c.x, c.y, rad);
      g.stroke({ color: c.color, width: 2, alpha });
      g.circle(c.x, c.y, rad * 0.72);
      g.stroke({ color: 0xffffff, width: 1, alpha: alpha * 0.65 });

      // Rotating arcane hexagram vertices
      for (let s = 0; s < 2; s++) {
        const base = rot + (s * Math.PI) / 3;
        for (let k = 0; k < 3; k++) {
          const a1 = base + (k * Math.PI * 2) / 3;
          const a2 = base + ((k + 1) * Math.PI * 2) / 3;
          g.moveTo(c.x + Math.cos(a1) * rad * 0.92, c.y + Math.sin(a1) * rad * 0.92);
          g.lineTo(c.x + Math.cos(a2) * rad * 0.92, c.y + Math.sin(a2) * rad * 0.92);
        }
        g.stroke({ color: c.color, width: 1.5, alpha: alpha * 0.9 });
      }
    }
    // Active mobile drag-to-aim spell trajectory / cone / AoE / wall preview!
    if (this.aimPreview) {
      const ap = this.aimPreview;
      const p = sim.player;
      const col = ap.cancelled ? 0xef4444 : Number.parseInt(ap.colorHex.replace('#', ''), 16) || 0xf0c75e;
      const alphaFill = ap.cancelled ? 0.14 : 0.22;
      const alphaStroke = ap.cancelled ? 0.65 : 0.92;

      if (ap.shape === 'cone') {
        // spell.spread is already a half-angle in radians (matches casting.ts!)
        const half = Math.max(0.22, ap.spread);
        g.moveTo(p.x, p.y);
        for (let i = 0; i <= 14; i++) {
          const a = ap.angle - half + (i / 14) * half * 2;
          g.lineTo(p.x + Math.cos(a) * ap.range, p.y + Math.sin(a) * ap.range);
        }
        g.closePath();
        g.fill({ color: col, alpha: alphaFill });
        g.stroke({ color: col, width: 2, alpha: alphaStroke });
      } else if (ap.shape === 'beam') {
        const halfW = Math.max(16, ap.spread * 0.5);
        const perpX = -Math.sin(ap.angle) * halfW;
        const perpY = Math.cos(ap.angle) * halfW;
        const ex = p.x + Math.cos(ap.angle) * ap.range;
        const ey = p.y + Math.sin(ap.angle) * ap.range;
        g.moveTo(p.x + perpX, p.y + perpY);
        g.lineTo(ex + perpX, ey + perpY);
        g.lineTo(ex - perpX, ey - perpY);
        g.lineTo(p.x - perpX, p.y - perpY);
        g.closePath();
        g.fill({ color: col, alpha: alphaFill });
        g.stroke({ color: col, width: 2, alpha: alphaStroke });
      } else if (ap.shape === 'aoe_cursor') {
        const rad = Math.max(26, ap.spread || 64);
        g.circle(ap.targetX, ap.targetY, rad);
        g.fill({ color: col, alpha: alphaFill });
        g.stroke({ color: col, width: 2, alpha: alphaStroke });
        g.moveTo(p.x, p.y);
        g.lineTo(ap.targetX, ap.targetY);
        g.stroke({ color: col, width: 1.4, alpha: alphaStroke * 0.55 });
      } else if (ap.shape === 'tile_wall') {
        // Preview all 3 tiles of the M5.0B perpendicular corridor barricade!
        const ts = 32;
        const cx = Math.floor(ap.targetX / ts) * ts + ts * 0.5;
        const cy = Math.floor(ap.targetY / ts) * ts + ts * 0.5;
        const wallAngle = Math.atan2(cy - p.y, cx - p.x);
        const perpX = Math.abs(Math.cos(wallAngle)) >= Math.abs(Math.sin(wallAngle)) ? 0 : ts;
        const perpY = Math.abs(Math.cos(wallAngle)) >= Math.abs(Math.sin(wallAngle)) ? ts : 0;
        for (const sign of [-1, 0, 1] as const) {
          const fx = cx + perpX * sign;
          const fy = cy + perpY * sign;
          if (sign !== 0 && Math.hypot(fx - p.x, fy - p.y) <= p.radius + ts * 0.6) continue;
          g.rect(fx - ts * 0.5 + 2, fy - ts * 0.5 + 2, 28, 28);
          g.fill({ color: col, alpha: sign === 0 ? alphaFill + 0.12 : alphaFill + 0.04 });
          g.stroke({ color: col, width: sign === 0 ? 2 : 1.5, alpha: alphaStroke });
        }
      } else {
        const ex = p.x + Math.cos(ap.angle) * ap.range;
        const ey = p.y + Math.sin(ap.angle) * ap.range;
        g.moveTo(p.x, p.y);
        g.lineTo(ex, ey);
        g.stroke({ color: col, width: 2.2, alpha: alphaStroke });
        g.circle(ex, ey, 6);
        g.stroke({ color: col, width: 1.5, alpha: alphaStroke });
      }
    }
  }

  private renderEntities(sim: GameSimulation, dt: number): void {
    const p = sim.player;
    const stats = computePlayerStats(p);

    // HD-2D Hero sprite: dual-pose Idle <-> Attack sprite swapping, fluid 60fps stride sway, & directional attack lunge!
    const isAttacking = p.attackRecoilTimer > 0;
    const desiredTex = this.getPlayerTexture(p.vocationId, isAttacking);
    if (this.playerSprite.texture !== desiredTex) {
      this.playerSprite.texture = desiredTex;
    }

    const bob = p.isMoving ? Math.abs(Math.sin(p.animTimer * 10)) * 3.4 : Math.sin(sim.elapsedTime * 3.1) * 0.8;
    const breathScaleY = p.isMoving || isAttacking ? 1.0 : 1 + Math.sin(sim.elapsedTime * 3.1) * 0.018;
    const strideTilt = p.isMoving ? Math.sin(p.animTimer * 10) * 0.06 : 0;
    const lungeProgress = isAttacking ? Math.max(0, Math.min(1, p.attackRecoilTimer / 0.24)) : 0;
    const sinLunge = Math.sin(lungeProgress * Math.PI);
    const animKind = p.attackAnimKind ?? 'melee';
    const targetPlayerHeight = isAttacking ? 62 : 58;
    const pScale = targetPlayerHeight / Math.max(1, this.playerSprite.texture.height);
    const lungeAngle = isAttacking ? p.attackAngle : p.aimAngle;
    const faceLeft = isAttacking ? Math.cos(p.attackAngle) < 0 : p.facing === 'left';

    // Weapon/spell-aware hero kinematics: melee lunge, ranged recoil, spin whirlwind, or cast lift!
    let offsetX = 0;
    let offsetY = -bob;
    let attackTilt = 0;
    let castStretch = 1;
    if (isAttacking) {
      if (animKind === 'ranged') {
        const kick = -sinLunge * 5.8;
        offsetX = Math.cos(lungeAngle) * kick;
        offsetY += Math.sin(lungeAngle) * kick;
        attackTilt = (faceLeft ? 0.08 : -0.08) * sinLunge;
      } else if (animKind === 'spin') {
        attackTilt = (faceLeft ? -1 : 1) * sinLunge * 0.42;
        offsetY -= sinLunge * 3.2;
      } else if (animKind === 'cast') {
        offsetY -= sinLunge * 6.4;
        castStretch = 1 + sinLunge * 0.05;
        attackTilt = (faceLeft ? -0.04 : 0.04) * sinLunge;
      } else {
        const lunge = sinLunge * 7.5;
        offsetX = Math.cos(lungeAngle) * lunge;
        offsetY += Math.sin(lungeAngle) * lunge;
        attackTilt = (faceLeft ? -0.08 : 0.08) * sinLunge;
      }
    }

    this.playerSprite.x = p.x + offsetX;
    this.playerSprite.y = p.y + offsetY;
    this.playerSprite.zIndex = p.y;
    const hitSquash = p.hitFlashTimer > 0 ? 1.08 : 1.0;
    this.playerSprite.scale.set(
      (faceLeft ? -pScale : pScale) * hitSquash,
      (pScale / hitSquash) * breathScaleY * castStretch,
    );
    this.playerSprite.rotation = strideTilt + attackTilt;
    this.playerSprite.tint =
      p.hitFlashTimer > 0
        ? p.hitFlashMana
          ? 0x60a5fa
          : 0xff7777
        : p.invulnTimer > 0
          ? 0xfef08a
          : 0xffffff;
    this.playerSprite.alpha = p.equipment.ring === 'stealth_ring' ? 0.52 : 1;

    // Periodic status-ailment particle emission on player & monsters
    this.statusEmitTimer -= dt;
    const emitStatusTick = this.statusEmitTimer <= 0;
    if (emitStatusTick) this.statusEmitTimer = 0.18;

    // Player ground contact shadow + active status auras
    const aura = this.playerAuraGraphics;
    aura.clear();
    aura.zIndex = p.y - 1;
    aura.ellipse(p.x, p.y + 8, 15, 6.2);
    aura.fill({ color: 0x07050a, alpha: 0.52 });

    if (p.isPromoted) {
      const gp = 0.45 + Math.sin(sim.elapsedTime * 4) * 0.18;
      aura.ellipse(p.x, p.y + 8, 20, 8.5);
      aura.stroke({ color: 0xf0c75e, width: 1.8, alpha: gp });
    }
    if (hasStatus(p.statuses, 'magic_shield')) {
      const pulse = 20 + Math.sin(sim.elapsedTime * 8) * 2;
      aura.circle(p.x, p.y - 6, pulse);
      aura.fill({ color: 0x3b82f6, alpha: 0.16 });
      aura.stroke({ color: 0x60a5fa, width: 2, alpha: 0.85 });
    }
    if (hasStatus(p.statuses, 'blood_rage')) {
      aura.circle(p.x, p.y + 2, 18);
      aura.stroke({ color: 0xef4444, width: 2, alpha: 0.9 });
    }
    if (hasStatus(p.statuses, 'iron_guard')) {
      for (let k = 0; k < 6; k++) {
        const a1 = (k * Math.PI) / 3 + sim.elapsedTime * 1.4;
        const a2 = ((k + 1) * Math.PI) / 3 + sim.elapsedTime * 1.4;
        aura.moveTo(p.x + Math.cos(a1) * 24, p.y - 6 + Math.sin(a1) * 24);
        aura.lineTo(p.x + Math.cos(a2) * 24, p.y - 6 + Math.sin(a2) * 24);
      }
      aura.stroke({ color: 0xe2e8f0, width: 2.5, alpha: 0.9 });
    }
    if (hasStatus(p.statuses, 'haste')) {
      aura.ellipse(p.x, p.y + 8, 16, 7);
      aura.stroke({ color: 0x38bdf8, width: 1.5, alpha: 0.7 });
    }
    if (hasStatus(p.statuses, 'eagle_eye')) {
      aura.circle(p.x, p.y + 2, 22);
      aura.stroke({ color: 0xf59e0b, width: 2, alpha: 0.92 });
    }
    if (hasStatus(p.statuses, 'radiant_ward')) {
      aura.circle(p.x, p.y - 6, 22);
      aura.fill({ color: 0xfde047, alpha: 0.14 });
      aura.stroke({ color: 0xfef08a, width: 2, alpha: 0.9 });
    }
    if (hasStatus(p.statuses, 'regen')) {
      const rPulse = 15 + Math.sin(sim.elapsedTime * 6) * 2;
      aura.ellipse(p.x, p.y + 6, rPulse, 6);
      aura.stroke({ color: 0x34d399, width: 1.5, alpha: 0.75 });
    }
    if (hasStatus(p.statuses, 'light')) {
      const lp = 0.25 + Math.sin(sim.elapsedTime * 3.5) * 0.1;
      aura.circle(p.x, p.y - 4, 28);
      aura.stroke({ color: 0xfef08a, width: 1.5, alpha: lp });
    }
    if (hasStatus(p.statuses, 'purify_ward')) {
      aura.circle(p.x, p.y - 4, 24);
      aura.stroke({ color: 0x4ade80, width: 1.8, alpha: 0.72 });
    }

    // Unmistakable on-sprite visuals for player ailments (Drunk stars, Paralyze shackles, Burn/Poison particles)
    if (hasStatus(p.statuses, 'drunk') && !stats.preventsDrunk) {
      for (let s = 0; s < 3; s++) {
        const da = sim.elapsedTime * 5.2 + (s * Math.PI * 2) / 3;
        const sx = p.x + Math.cos(da) * 14;
        const sy = p.y - 38 + Math.sin(da) * 4.5;
        aura.circle(sx, sy, 2.4);
        aura.fill({ color: s % 2 === 0 ? 0xfef08a : 0xa3e635, alpha: 0.95 });
      }
    }
    if (hasStatus(p.statuses, 'paralyze')) {
      aura.ellipse(p.x, p.y + 6, 17, 7.5);
      aura.stroke({ color: 0xc084fc, width: 2.2, alpha: 0.9 });
      if (emitStatusTick) this.spawnParticles(p.x, p.y - 4, 2, 0xa855f7, 0xf5d0fe, 40, 'spark');
    }
    if (hasStatus(p.statuses, 'burn') && emitStatusTick) {
      this.spawnParticles(p.x, p.y - 8, 2, 0xf97316, 0xfef08a, 48, 'spark', -65);
    }
    if (hasStatus(p.statuses, 'poison') && emitStatusTick) {
      this.spawnParticles(p.x, p.y - 6, 2, 0x22c55e, 0xbef264, 36, 'dot', -45);
    }

    // Crisp directional aim chevron around player + subtle dashed target-lock guide line!
    const lockedTarget = sim.getLockedTarget();
    const displayAngle = lockedTarget
      ? Math.atan2(lockedTarget.y - p.y, lockedTarget.x - p.x)
      : p.aimAngle;
    const aimDist = 26;
    const tipX = p.x + Math.cos(displayAngle) * (aimDist + 5);
    const tipY = p.y + Math.sin(displayAngle) * (aimDist + 5);
    const leftX = p.x + Math.cos(displayAngle - 0.19) * (aimDist - 2);
    const leftY = p.y + Math.sin(displayAngle - 0.19) * (aimDist - 2);
    const rightX = p.x + Math.cos(displayAngle + 0.19) * (aimDist - 2);
    const rightY = p.y + Math.sin(displayAngle + 0.19) * (aimDist - 2);
    aura.moveTo(tipX, tipY);
    aura.lineTo(leftX, leftY);
    aura.lineTo(rightX, rightY);
    aura.closePath();
    aura.fill({ color: lockedTarget ? 0xf87171 : 0xfef08a, alpha: 0.94 });
    aura.stroke({ color: 0x09070c, width: 1.2, alpha: 0.9 });

    if (lockedTarget && !this.aimPreview) {
      const dist = Math.hypot(lockedTarget.x - p.x, lockedTarget.y - p.y);
      if (dist > 44) {
        const steps = Math.min(10, Math.floor((dist - 36) / 18));
        for (let i = 1; i <= steps; i++) {
          const frac = (32 + i * 18) / dist;
          if (frac >= 0.92) break;
          const dx = p.x + (lockedTarget.x - p.x) * frac;
          const dy = p.y + (lockedTarget.y - p.y) * frac;
          aura.circle(dx, dy, 1.5);
          aura.fill({ color: 0xf87171, alpha: 0.48 });
        }
      }
    }

    // Diegetic Around-Hero Curved HP Arc (visible when <65% HP so you never take eyes off projectiles!)
    const hpFrac = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
    if (hpFrac < 0.65) {
      const arcR = 23;
      const startA = Math.PI * 0.16;
      const spanA = Math.PI * 0.68;
      const endA = startA + spanA;
      const fillEnd = startA + spanA * hpFrac;
      const lowPulse = hpFrac < 0.3 ? 0.65 + Math.sin(sim.elapsedTime * 14) * 0.35 : 0.92;
      const arcCol = hpFrac < 0.3 ? 0xef4444 : hpFrac < 0.5 ? 0xf59e0b : 0x4ade80;
      aura.moveTo(p.x + Math.cos(startA) * arcR, p.y + 4 + Math.sin(startA) * arcR);
      aura.arc(p.x, p.y + 4, arcR, startA, endA);
      aura.stroke({ color: 0x09070c, width: 4.5, alpha: 0.72 });
      if (hpFrac > 0.01) {
        aura.moveTo(p.x + Math.cos(startA) * arcR, p.y + 4 + Math.sin(startA) * arcR);
        aura.arc(p.x, p.y + 4, arcR, startA, fillEnd);
        aura.stroke({ color: arcCol, width: 2.6, alpha: lowPulse });
      }
    }

    // Abyssal Power Sigil active aura (crimson-violet glow while +30% dmg / +15% taken)
    if (hasStatus(p.statuses, 'abyssal_surge')) {
      const ap = 0.6 + Math.sin(sim.elapsedTime * 9) * 0.25;
      aura.circle(p.x, p.y - 2, 24);
      aura.stroke({ color: 0xc084fc, width: 2.2, alpha: ap });
    }

    // Overhead cracked-shield alert + floating broken-shield emblem when boxed in past maxShieldTargets!
    if (this.shieldBreakBadgeTimer > 0) {
      this.shieldBreakBadgeTimer = Math.max(0, this.shieldBreakBadgeTimer - dt);
    }
    if (p.shieldedHitsThisCycle > stats.maxShieldTargets || this.shieldBreakBadgeTimer > 0) {
      const sp = 0.68 + Math.sin(sim.elapsedTime * 22) * 0.32;
      aura.circle(p.x, p.y - 6, 25);
      aura.stroke({ color: 0xef4444, width: 2.5, alpha: sp });
      // Crisp cracked shield glyph right beside hero shoulder
      const bx = p.x + 20;
      const by = p.y - 26;
      aura.moveTo(bx, by - 7);
      aura.lineTo(bx + 6, by - 5);
      aura.lineTo(bx + 5, by + 2);
      aura.lineTo(bx, by + 7);
      aura.lineTo(bx - 5, by + 2);
      aura.lineTo(bx - 6, by - 5);
      aura.closePath();
      aura.fill({ color: 0x7f1d1d, alpha: 0.9 * sp });
      aura.stroke({ color: 0xfca5a5, width: 1.5, alpha: sp });
      // Diagonal fracture crack
      aura.moveTo(bx - 2, by - 5);
      aura.lineTo(bx + 1, by - 1);
      aura.lineTo(bx - 1, by + 1);
      aura.lineTo(bx + 2, by + 5);
      aura.stroke({ color: 0xfef08a, width: 1.5, alpha: sp });
    }

    const cursorWorld = this.screenToWorld(this.cursorScreenX, this.cursorScreenY);

    // Sync interactive HD-2D dungeon props (Barrels, Cursed Strongboxes, Buff Shrines)
    const activePropIds = new Set<number>();
    for (const prop of sim.props) {
      if (prop.state === 'destroyed') continue;
      activePropIds.add(prop.id);

      let entry = this.propSprites.get(prop.id);
      if (!entry) {
        const container = new Container();
        const aura = new Graphics();
        const destructibleTex =
          prop.id % 3 === 1
            ? (this.sprites.propCrateCluster ?? this.sprites.propBarrel)
            : prop.id % 3 === 2
              ? (this.sprites.propRubbleUrns ?? this.sprites.propBarrel)
              : this.sprites.propBarrel;
        const propTex =
          prop.kind === 'barrel'
            ? (destructibleTex ?? this.sprites.lootBag ?? this.sprites.tileFloor)
            : prop.kind === 'oil_cask'
              ? (this.sprites.propOilCask ?? this.sprites.propBarrel ?? this.sprites.tileFloor)
              : prop.kind === 'crypt_brazier'
                ? (this.sprites.propCryptBrazierUnlit ?? this.sprites.tileBrazierHd ?? this.sprites.tileFloor)
                : prop.kind === 'descent_shrine'
                  ? (this.sprites.priestess_lyssa ?? this.sprites.propWaygate ?? this.sprites.tileBlessingShrine ?? this.sprites.tileFloor)
                  : prop.kind === 'blood_seal'
                    ? (this.sprites.propAbyssalSigil ?? this.sprites.propBossBell ?? this.sprites.tileBrazierHd ?? this.sprites.tileFloor)
                    : prop.kind === 'breach_tear'
                      ? (this.sprites.propAbyssalSigil ?? this.sprites.vfxCastSigil ?? this.sprites.tileFloor)
                      : prop.kind === 'boss_bell'
                      ? (this.sprites.propBossBell ?? this.sprites.propShrineFury ?? this.sprites.tileFloor)
                      : prop.kind === 'waygate'
                        ? (this.sprites.propWaygate ?? this.sprites.propShrineMana ?? this.sprites.tileFloor)
                        : prop.kind === 'abyssal_sigil'
                          ? (this.sprites.propAbyssalSigil ?? this.sprites.vfxCastSigil ?? this.sprites.tileFloor)
                          : prop.kind === 'cursed_chest'
                            ? (this.sprites.propCursedChest ?? this.sprites.lootBag ?? this.sprites.tileFloor)
                            : prop.kind === 'tombstone'
                              ? (this.sprites.propTombstone ?? this.sprites.tileBlessingShrine ?? this.sprites.tileFloor)
                              : prop.kind === 'shrine_fury'
                                ? (this.sprites.propShrineFury ?? this.sprites.tileBlessingShrine ?? this.sprites.tileFloor)
                                : prop.kind === 'shrine_mana'
                                  ? (this.sprites.propShrineMana ?? this.sprites.propShrineHeal ?? this.sprites.tileFloor)
                                  : (this.sprites.propShrineHeal ?? this.sprites.tileBlessingShrine ?? this.sprites.tileFloor);
        const sprite = new Sprite(propTex);
        sprite.anchor.set(
          0.5,
          prop.kind === 'abyssal_sigil' || prop.kind === 'blood_seal' || prop.kind === 'breach_tear' ? 0.5 : 0.78,
        );
        const flameGfx = new Graphics();
        container.addChild(aura);
        container.addChild(sprite);
        container.addChild(flameGfx);
        let promptText: Text | undefined;
        if (prop.kind !== 'barrel') {
          promptText = new Text({
            text:
              prop.kind === 'descent_shrine'
                ? 'PRIESTESS LYSSA • WALK IN OR [T] TO DESCEND'
                : prop.kind === 'blood_seal'
                  ? 'BLOOD SEAL • STAND OR [T] TO IGNITE'
                  : prop.kind === 'breach_tear'
                    ? 'ABYSSAL BREACH • WALK IN OR [T]'
                    : prop.kind === 'cursed_chest'
                    ? 'STAND OR [T] • UNSEAL'
                    : prop.kind === 'tombstone'
                      ? 'STAND OR [T] • HONOR GRAVE'
                      : prop.kind === 'oil_cask'
                        ? 'STRIKE TO DETONATE'
                        : prop.kind === 'boss_bell'
                          ? 'STAND OR [T] • SUMMON BOSS'
                          : prop.kind === 'waygate'
                            ? 'HOLD • EARLY ESCAPE'
                            : prop.kind === 'crypt_brazier'
                              ? 'WALK ON • IGNITE SANCTUARY'
                              : prop.kind === 'abyssal_sigil'
                                ? 'POWER SIGIL (+30% DMG / +15% TAKEN)'
                                : 'WALK ON OR [T]',
            style: new TextStyle({
              fontFamily: 'Cinzel, Georgia, serif',
              fontSize: prop.kind === 'descent_shrine' ? 10.5 : 9.5,
              fontWeight: '700',
              fill:
                prop.kind === 'descent_shrine'
                  ? '#FEF08A'
                  : prop.kind === 'blood_seal' || prop.kind === 'cursed_chest' || prop.kind === 'boss_bell' || prop.kind === 'oil_cask'
                    ? '#FCA5A5'
                    : prop.kind === 'tombstone' || prop.kind === 'waygate'
                      ? '#7DD3FC'
                      : prop.kind === 'abyssal_sigil' || prop.kind === 'breach_tear'
                        ? '#F0ABFC'
                        : '#E4D5BC',
              stroke: { color: '#090807', width: 3.2 },
            }),
          });
          promptText.anchor.set(0.5);
          promptText.y = prop.kind === 'descent_shrine' ? -66 : -48;
          promptText.visible = false;
          container.addChild(promptText);
        }
        this.ySortedLayer.addChild(container);
        entry = { container, sprite, aura, flameGfx, promptText };
        this.propSprites.set(prop.id, entry);
      }

      // Swap Fallen Hero Tombstone sprite to the radiant Consecrated HD-2D Tombstone when honored!
      if (prop.kind === 'tombstone' && prop.consecrated && this.sprites.propTombstoneConsecrated) {
        if (entry.sprite.texture !== this.sprites.propTombstoneConsecrated) {
          entry.sprite.texture = this.sprites.propTombstoneConsecrated;
        }
      }
      // Swap Floor -2 Crypt Brazier from Unlit Ash Bowl -> Blazing Lit Sanctified Brazier!
      if (prop.kind === 'crypt_brazier') {
        const wantedTex =
          prop.state === 'used'
            ? (this.sprites.propCryptBrazierLit ?? this.sprites.tileBrazierHd)
            : (this.sprites.propCryptBrazierUnlit ?? this.sprites.tileBrazierHd);
        if (wantedTex && entry.sprite.texture !== wantedTex) {
          entry.sprite.texture = wantedTex;
        }
      }

      const targetH =
        prop.kind === 'barrel'
          ? 38
          : prop.kind === 'oil_cask'
            ? 44
            : prop.kind === 'descent_shrine'
              ? 64
              : prop.kind === 'blood_seal'
                ? 62
                : prop.kind === 'breach_tear'
                  ? 66
                  : prop.kind === 'boss_bell'
                  ? 64
                  : prop.kind === 'abyssal_sigil'
                    ? 76
                    : prop.kind === 'waygate'
                      ? 68
                      : prop.kind === 'crypt_brazier'
                        ? 50
                        : prop.kind === 'cursed_chest'
                          ? 46
                          : prop.kind === 'tombstone'
                            ? 60
                            : 56;
      const sc = targetH / Math.max(1, entry.sprite.texture.height);
      const flipX = prop.kind === 'barrel' && prop.id % 2 === 1 ? -1 : 1;
      entry.sprite.scale.set(sc * flipX, sc);
      entry.container.x = prop.x;
      entry.container.y = prop.y;
      entry.container.zIndex =
        prop.kind === 'abyssal_sigil' || prop.kind === 'blood_seal' || prop.kind === 'breach_tear'
          ? prop.y - 120
          : prop.y;
      const keepFullBright =
        Boolean(prop.consecrated) ||
        prop.kind === 'crypt_brazier' ||
        prop.kind === 'descent_shrine' ||
        prop.kind === 'blood_seal';
      entry.sprite.alpha =
        prop.kind === 'abyssal_sigil'
          ? 0.92
          : prop.state === 'used' && !keepFullBright
            ? 0.45
            : 1;
      entry.sprite.tint =
        prop.kind === 'blood_seal'
          ? prop.state === 'used'
            ? 0x86efac
            : 0xf87171
          : prop.kind === 'oil_cask' && !this.sprites.propOilCask
            ? 0xff7b47
            : prop.kind === 'boss_bell' && !this.sprites.propBossBell
              ? 0xfca5a5
              : prop.kind === 'waygate' && !this.sprites.propWaygate
                ? 0x7dd3fc
                : prop.kind === 'abyssal_sigil' && !this.sprites.propAbyssalSigil
                  ? 0xc084fc
                  : prop.kind === 'crypt_brazier' && !this.sprites.propCryptBrazierUnlit
                    ? prop.state === 'used'
                      ? 0xfef08a
                      : 0x8b857e
                    : prop.state === 'used' && !prop.consecrated && prop.kind !== 'crypt_brazier' && prop.kind !== 'descent_shrine'
                      ? 0x6b635a
                      : prop.kind === 'shrine_mana' && !this.sprites.propShrineMana
                        ? 0x93c5fd
                        : 0xffffff;

      const ag = entry.aura;
      ag.clear();
      entry.flameGfx.clear();
      ag.ellipse(0, 5, prop.kind === 'barrel' || prop.kind === 'oil_cask' ? 14 : 19, prop.kind === 'barrel' || prop.kind === 'oil_cask' ? 6 : 8);
      ag.fill({ color: 0x07050a, alpha: 0.52 });

      // Lit Floor -2 Crypt Brazier emits a gleaming 190px Golden Sanctuary circle stripping -20% enemy resist + foreground flame!
      if (prop.kind === 'crypt_brazier' && prop.state === 'used') {
        const pulse = 0.78 + Math.sin(sim.elapsedTime * 5 + prop.id) * 0.2;
        ag.circle(0, 0, 190);
        ag.fill({ color: 0xd4a857, alpha: 0.06 * pulse });
        ag.stroke({ color: 0xe6be63, width: 1.8, alpha: 0.52 * pulse });
        // Render flickering golden flame IN FRONT of the brazier basin!
        entry.flameGfx.circle(0, -28, 13 * pulse);
        entry.flameGfx.fill({ color: 0xe87b24, alpha: 0.36 * pulse });
        entry.flameGfx.circle(Math.sin(sim.elapsedTime * 12 + prop.id) * 1.4, -30, 7 * pulse);
        entry.flameGfx.fill({ color: 0xfef08a, alpha: 0.72 * pulse });
      }

      // Radiant Golden Post-Boss Sanctuary Guide Portal beneath Priestess Lyssa!
      if (prop.kind === 'descent_shrine') {
        const pulse = 0.78 + Math.sin(sim.elapsedTime * 4.6) * 0.22;
        ag.circle(0, 2, 48 * pulse);
        ag.fill({ color: 0xd4a857, alpha: 0.16 * pulse });
        ag.stroke({ color: 0xfef08a, width: 2.6, alpha: 0.92 * pulse });
        ag.circle(0, 2, 32);
        ag.stroke({ color: 0x4ade80, width: 1.6, alpha: 0.78 * pulse });
        // Soft rising sanctuary beacon pillar behind Priestess Lyssa
        ag.rect(-14, -96, 28, 98);
        ag.fill({ color: 0xfef08a, alpha: 0.1 * pulse });
        ag.rect(-5, -108, 10, 110);
        ag.fill({ color: 0xfef9c3, alpha: 0.18 * pulse });
      }

      if (prop.kind === 'blood_seal') {
        const pulse = 0.72 + Math.sin(sim.elapsedTime * 5.6 + prop.id) * 0.25;
        const lit = prop.state === 'used';
        ag.circle(0, 0, lit ? 44 : 50);
        ag.fill({ color: lit ? 0x16a34a : 0x991b1b, alpha: (lit ? 0.18 : 0.22) * pulse });
        ag.stroke({ color: lit ? 0x86efac : 0xf87171, width: 2.5, alpha: 0.92 * pulse });
      }

      if (prop.kind === 'breach_tear' && prop.state === 'intact') {
        const pulse = 0.72 + Math.sin(sim.elapsedTime * 6.5 + prop.id) * 0.28;
        ag.circle(0, 0, 44 * pulse);
        ag.fill({ color: 0x7e22ce, alpha: 0.24 * pulse });
        ag.stroke({ color: 0xf0abfc, width: 2.6, alpha: 0.95 * pulse });
        ag.circle(0, 0, 22);
        ag.fill({ color: 0x2e1065, alpha: 0.7 });
        ag.stroke({ color: 0xc084fc, width: 1.8, alpha: 0.9 });
      }

      if (prop.kind === 'abyssal_sigil') {
        const pulse = 0.7 + Math.sin(sim.elapsedTime * 5.2 + prop.id) * 0.25;
        ag.circle(0, 0, 54);
        ag.fill({ color: 0x7e22ce, alpha: 0.14 * pulse });
        ag.stroke({ color: 0xe879f9, width: 2.2, alpha: 0.85 * pulse });
      }

      if (prop.kind === 'tombstone' && prop.consecrated) {
        const pulse = 0.65 + Math.sin(sim.elapsedTime * 3.5 + prop.id) * 0.2;
        ag.ellipse(0, 5, 25, 10);
        ag.fill({ color: 0xfacc15, alpha: 0.16 * pulse });
        ag.stroke({ color: 0xfef08a, width: 1.8, alpha: 0.72 * pulse });
      }

      if (prop.kind !== 'barrel' && prop.state !== 'used') {
        const pulse = 0.65 + Math.sin(sim.elapsedTime * 4.5 + prop.id) * 0.25;
        const dist = Math.hypot(prop.x - p.x, prop.y - p.y);
        const near = dist <= 115;
        const col =
          prop.kind === 'descent_shrine'
            ? 0xfacc15
            : prop.kind === 'blood_seal' || prop.kind === 'cursed_chest' || prop.kind === 'boss_bell'
              ? 0xef4444
              : prop.kind === 'oil_cask'
                ? 0xf97316
                : prop.kind === 'tombstone' || prop.kind === 'waygate'
                  ? 0x38bdf8
                  : prop.kind === 'abyssal_sigil' || prop.kind === 'breach_tear'
                    ? 0xd946ef
                    : prop.kind === 'crypt_brazier'
                      ? 0xfacc15
                      : prop.kind === 'shrine_heal'
                        ? 0x4ade80
                        : prop.kind === 'shrine_mana'
                          ? 0x38bdf8
                          : 0xf97316;
        if (
          prop.kind !== 'abyssal_sigil' &&
          prop.kind !== 'descent_shrine' &&
          prop.kind !== 'blood_seal' &&
          prop.kind !== 'breach_tear'
        ) {
          ag.ellipse(0, 5, near ? 28 : 22, near ? 12 : 9);
          ag.fill({ color: col, alpha: (near ? 0.24 : 0.12) * pulse });
          ag.stroke({ color: col, width: near ? 2.2 : 1.4, alpha: (near ? 0.95 : 0.6) * pulse });
        }

        // Circular stand-channel progress ring (Strongboxes, Tombstones, Blood Bell, Waygate, Descent Shrine, Blood Seals!)
        const ch = prop.channelProgress ?? 0;
        if (
          (prop.kind === 'cursed_chest' ||
            prop.kind === 'tombstone' ||
            prop.kind === 'boss_bell' ||
            prop.kind === 'waygate' ||
            prop.kind === 'descent_shrine' ||
            prop.kind === 'blood_seal' ||
            prop.kind === 'breach_tear') &&
          prop.state === 'intact' &&
          ch > 0.01
        ) {
          const r = prop.kind === 'waygate' || prop.kind === 'descent_shrine' ? 46 : 36;
          const startA = -Math.PI / 2;
          const endA = startA + Math.PI * 2 * ch;
          ag.circle(0, -10, r);
          ag.stroke({ color: 0x09070c, width: 5, alpha: 0.78 });
          ag.moveTo(Math.cos(startA) * r, -10 + Math.sin(startA) * r);
          ag.arc(0, -10, r, startA, endA);
          ag.stroke({
            color:
              prop.kind === 'descent_shrine'
                ? 0x4ade80
                : prop.kind === 'blood_seal'
                  ? 0xf87171
                  : prop.kind === 'waygate'
                    ? 0x38bdf8
                    : prop.kind === 'tombstone'
                      ? 0x93c5fd
                      : 0xfef08a,
            width: 3.6,
            alpha: 0.98,
          });
        }

        if (entry.promptText) {
          if (prop.state === 'active_ambush') {
            entry.promptText.visible = true;
            entry.promptText.text =
              prop.kind === 'tombstone'
                ? 'SLAY ENRAGED KILLER!'
                : `SLAY GUARDIANS (${prop.guardiansRemaining})`;
          } else {
            entry.promptText.visible =
              near ||
              prop.kind === 'descent_shrine' ||
              prop.kind === 'blood_seal' ||
              prop.kind === 'breach_tear' ||
              prop.kind === 'waygate' ||
              prop.kind === 'boss_bell';
            if (prop.kind === 'descent_shrine') {
              entry.promptText.text =
                ch > 0.05
                  ? `ENTERING SHRINE... ${Math.round(ch * 100)}%`
                  : 'PRIESTESS LYSSA • WALK IN OR [T] TO DESCEND';
            } else if (prop.kind === 'breach_tear') {
              entry.promptText.text =
                ch > 0.05
                  ? `TEARING BREACH... ${Math.round(ch * 100)}%`
                  : 'ABYSSAL BREACH • WALK IN OR [T]';
            } else if (prop.kind === 'blood_seal') {
              entry.promptText.text =
                ch > 0.05
                  ? `IGNITING BLOOD SEAL... ${Math.round(ch * 100)}%`
                  : 'BLOOD SEAL • STAND OR [T] TO IGNITE';
            } else if (prop.kind === 'cursed_chest') {
              entry.promptText.text =
                ch > 0.05 ? `UNSEALING... ${Math.round(ch * 100)}%` : 'STAND OR [T] • UNSEAL';
            } else if (prop.kind === 'tombstone' && prop.grave) {
              entry.promptText.text =
                ch > 0.05
                  ? `WAKING KILLER... ${Math.round(ch * 100)}%`
                  : `HERE FELL ${prop.grave.heroName.toUpperCase()} • [T]`;
            } else if (prop.kind === 'waygate') {
              const wgSec = computeSealModifiers(sim.activeSeals).waygateDuration;
              entry.promptText.text =
                ch > 0.02
                  ? `EXTRACTING... ${Math.ceil((1 - ch) * wgSec)}s`
                  : `CRACKED WAYGATE • HOLD ${wgSec}s TO ESCAPE`;
            } else if (prop.kind === 'boss_bell') {
              entry.promptText.text =
                ch > 0.05 ? `RINGING BELL... ${Math.round(ch * 100)}%` : 'BLOOD BELL • [T] SUMMON BOSS';
            } else if (prop.kind === 'oil_cask') {
              entry.promptText.text = 'EXPLOSIVE OIL CASK';
            } else if (prop.kind === 'abyssal_sigil') {
              entry.promptText.text = 'POWER SIGIL (+30% DMG / +15% TAKEN)';
            } else if (prop.kind === 'crypt_brazier') {
              entry.promptText.text = 'WALK ON • IGNITE SANCTUARY';
            } else {
              entry.promptText.text = `WALK ON OR [T] • ${prop.label.toUpperCase()}`;
            }
          }
          entry.promptText.y = (prop.kind === 'descent_shrine' ? -66 : -50) + Math.sin(sim.elapsedTime * 4 + prop.id) * 2;
        }
      } else if (entry.promptText) {
        entry.promptText.visible = false;
      }
    }

    for (const [id, entry] of this.propSprites) {
      if (!activePropIds.has(id)) {
        this.ySortedLayer.removeChild(entry.container);
        entry.container.destroy({ children: true });
        this.propSprites.delete(id);
      }
    }

    // Sync Haunted Run Ghosts (Daily Sunken Gauntlet spectral replays!)
    const activeGhostIds = new Set<string>();
    if (this.enableHauntedGhosts && sim.hauntedGhosts.length > 0) {
      for (const trail of sim.hauntedGhosts) {
        const pose = sampleGhostPose(trail, sim.elapsedTime, sim.floor.floorNumber);
        if (!pose.visible) continue;
        activeGhostIds.add(trail.id);

        let gEntry = this.ghostSprites.get(trail.id);
        if (!gEntry) {
          const container = new Container();
          const aura = new Graphics();
          const sprite = new Sprite(this.getPlayerTexture(trail.vocationId, false));
          sprite.anchor.set(0.5, 0.8);
          const label = new Text({
            text: trail.heroName,
            style: new TextStyle({
              fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
              fontSize: 9,
              fontWeight: '700',
              fill: trail.isPersonalBest ? '#86efac' : trail.tier === 'gold' ? '#fef08a' : '#7dd3fc',
              stroke: { color: '#09070c', width: 2.8 },
            }),
          });
          label.anchor.set(0.5);
          label.y = -50;
          container.addChild(aura, sprite, label);
          this.ySortedLayer.addChild(container);
          gEntry = { container, aura, sprite, label };
          this.ghostSprites.set(trail.id, gEntry);
        }

        const pulse = 0.65 + Math.sin(sim.elapsedTime * 5 + pose.x * 0.02) * 0.22;
        gEntry.container.x = pose.x;
        gEntry.container.y = pose.y;
        gEntry.container.zIndex = pose.y - 4;
        gEntry.aura.clear();

        if (pose.hasFallen) {
          const tombTex = this.sprites.propTombstone ?? this.sprites.corpseBones ?? this.sprites.lootBag;
          if (tombTex && gEntry.sprite.texture !== tombTex) gEntry.sprite.texture = tombTex;
          const sc = 42 / Math.max(1, gEntry.sprite.texture.height);
          gEntry.sprite.scale.set(sc, sc);
          gEntry.sprite.alpha = 0.56 * pulse;
          gEntry.sprite.tint = 0x93c5fd;
          gEntry.sprite.y = 0;
          gEntry.label.text = `☠ ${trail.heroName} fell here`;
          gEntry.label.y = -44;
          gEntry.aura.ellipse(0, 4, 18, 7);
          gEntry.aura.stroke({ color: 0x60a5fa, width: 1.5, alpha: 0.55 * pulse });
        } else {
          const heroTex = this.getPlayerTexture(trail.vocationId, false);
          if (gEntry.sprite.texture !== heroTex) gEntry.sprite.texture = heroTex;
          const sc = 62 / Math.max(1, heroTex.height);
          const flipX = pose.facing === 'left' ? -1 : 1;
          gEntry.sprite.scale.set(flipX * sc, sc);
          gEntry.sprite.alpha = 0.36 + Math.sin(sim.elapsedTime * 4) * 0.06;
          gEntry.sprite.tint = trail.isPersonalBest ? 0x86efac : trail.tier === 'gold' ? 0xfef08a : 0x7dd3fc;
          gEntry.sprite.y = -Math.abs(Math.sin(sim.elapsedTime * 7)) * 2.5;
          gEntry.label.text = `✦ ${trail.heroName}${trail.isPersonalBest ? ' (PB)' : ''}`;
          gEntry.label.y = -52;
          gEntry.aura.ellipse(0, 3, 18, 7);
          gEntry.aura.fill({ color: trail.tier === 'gold' ? 0xfacc15 : 0x38bdf8, alpha: 0.16 * pulse });
          gEntry.aura.stroke({ color: trail.tier === 'gold' ? 0xfef08a : 0x7dd3fc, width: 1.3, alpha: 0.45 * pulse });
        }
      }
    }
    for (const [gid, gEntry] of this.ghostSprites) {
      if (!activeGhostIds.has(gid)) {
        this.ySortedLayer.removeChild(gEntry.container);
        gEntry.container.destroy({ children: true });
        this.ghostSprites.delete(gid);
      }
    }

    // Sync active monsters
    const activeIds = new Set<number>();
    for (const m of sim.monsters) {
      activeIds.add(m.id);
      let entry = this.monsterSprites.get(m.id);
      if (!entry) {
        const container = new Container();
        const sprite = new Sprite(this.getMonsterTexture(m.defId, false));
        sprite.anchor.set(0.5, 0.72);
        const hpBar = new Graphics();
        container.addChild(hpBar);
        container.addChild(sprite);
        container.setChildIndex(hpBar, 1);
        let eliteLabel: Text | undefined;
        if (m.isTreasureGoblin) {
          eliteLabel = new Text({
            text: '★ TREASURE GOBLIN',
            style: new TextStyle({
              fontFamily: 'Almendra, Georgia, serif',
              fontSize: 10.5,
              fontWeight: '700',
              fill: '#FDE047',
              stroke: { color: '#09070c', width: 3.2 },
            }),
          });
          eliteLabel.anchor.set(0.5);
          container.addChild(eliteLabel);
        } else if (m.eliteAffix) {
          const affixes =
            m.eliteAffixes && m.eliteAffixes.length > 0 ? m.eliteAffixes : [m.eliteAffix];
          const labelFor = (a: typeof m.eliteAffix) =>
            a === 'vampiric'
              ? 'VAMPIRIC'
              : a === 'molten'
                ? 'MOLTEN'
                : a === 'hasted'
                  ? 'HASTED'
                  : a === 'teleporter'
                    ? 'TELEPORTER'
                    : a === 'shielding'
                      ? 'SHIELDING'
                      : 'WARDED';
          const affixText = `★ ${affixes.map(labelFor).join(' • ')}`;
          const affixFill =
            m.eliteAffix === 'vampiric'
              ? '#FCA5A5'
              : m.eliteAffix === 'molten'
                ? '#FDBA74'
                : m.eliteAffix === 'hasted'
                  ? '#7DD3FC'
                  : m.eliteAffix === 'teleporter'
                    ? '#F0ABFC'
                    : m.eliteAffix === 'shielding'
                      ? '#22D3EE'
                      : '#E9D5FF';
          eliteLabel = new Text({
            text: affixText,
            style: new TextStyle({
              fontFamily: 'Almendra, Georgia, serif',
              fontSize: affixes.length >= 3 ? 9 : 10,
              fontWeight: '700',
              fill: affixFill,
              stroke: { color: '#09070c', width: 3 },
            }),
          });
          eliteLabel.anchor.set(0.5);
          container.addChild(eliteLabel);
        }
        this.ySortedLayer.addChild(container);
        entry = { container, sprite, hpBar, eliteLabel };
        this.monsterSprites.set(m.id, entry);
      }

      // Dual-pose Idle <-> Attack swapping across ALL 20 monsters + 2-beat Telegraph Coil -> Strike Lunge!
      const isAttacking = Boolean(m.telegraph) || (m.attackAnimTimer ?? 0) > 0;
      const wantedTex = this.getMonsterTexture(m.defId, isAttacking);
      if (entry.sprite.texture !== wantedTex) {
        entry.sprite.texture = wantedTex;
      }

      const telegraphProg = m.telegraph
        ? Math.max(0, Math.min(1, 1 - m.telegraph.remaining / Math.max(0.01, m.telegraph.duration)))
        : 0;
      const mbob = m.telegraph ? 0 : Math.abs(Math.sin(m.animTimer * 8)) * (m.isBoss ? 3.5 : 2.2);
      const mtilt = m.telegraph ? 0 : Math.sin(m.animTimer * 8) * (m.isBoss ? 0.03 : 0.045);

      let offsetX = 0;
      let offsetY = 0;
      if (m.telegraph) {
        // Beat 1: Subtle backward anticipation coil + micro-tremor in final 35% of telegraph windup
        const recoil = -telegraphProg * (m.isBoss ? 5.5 : 3.5);
        const tremor =
          !this.reducedMotion && telegraphProg > 0.65
            ? Math.sin(sim.elapsedTime * 55 + m.id) * 0.85
            : 0;
        offsetX = Math.cos(m.telegraph.angle) * recoil + tremor;
        offsetY = Math.sin(m.telegraph.angle) * recoil;
      } else if (m.attackAnimTimer && m.attackAnimTimer > 0 && m.attackAngle !== undefined) {
        // Beat 2: Snappy forward strike lunge normalized to exact attackAnimTimer duration (zero 0.1s stall!)
        const mLunge =
          Math.sin(Math.min(1, m.attackAnimTimer / (m.isBoss ? 0.55 : 0.3)) * Math.PI) *
          (m.isBoss ? 10 : 6);
        offsetX = Math.cos(m.attackAngle) * mLunge;
        offsetY = Math.sin(m.attackAngle) * mLunge;
      }

      const mDef = getMonsterDef(m.defId);
      const baseHeight = m.isBoss
        ? 118
        : m.defId === 'rat'
          ? 36
          : m.defId === 'poison_spider'
            ? 38
            : Math.max(46, Math.min(84, Math.round(mDef.spriteSize * 0.94)));
      const targetHeight = !m.isBoss && m.eliteAffix ? Math.round(baseHeight * 1.12) : baseHeight;
      // Lock scale to idle texture dimensions (idle + attack share identical pixel scale from chroma_cut)
      // and clamp wide quadruped/arachnid footprints so vermin never tower horizontally over humanoids.
      const idleTex = this.getMonsterTexture(m.defId, false);
      const idleH = Math.max(1, idleTex.height);
      const idleW = Math.max(1, idleTex.width);
      const maxWidthRatio = m.isBoss ? 1.42 : 1.32;
      const mScale = Math.min(targetHeight / idleH, (targetHeight * maxWidthRatio) / idleW);
      const hitPunch = m.hitFlashTimer > 0 ? 1.13 : m.telegraph ? 1 + telegraphProg * 0.08 : 1.0;
      entry.container.x = m.x + offsetX;
      entry.container.y = m.y + offsetY;
      entry.container.zIndex = m.y;

      // Draw crimson arcane tether chain linking active Cursed Chest Guardians to their Strongbox!
      if (m.cursedChestId !== undefined) {
        const chest = sim.props.find((pr) => pr.id === m.cursedChestId && pr.state === 'active_ambush');
        if (chest) {
          this.telegraphGraphics.moveTo(chest.x, chest.y - 10);
          this.telegraphGraphics.lineTo(m.x, m.y - 12);
          this.telegraphGraphics.stroke({ color: 0xef4444, width: 1.6, alpha: 0.48 });
        }
      }

      const aimAngle = m.telegraph
        ? m.telegraph.angle
        : (m.attackAnimTimer ?? 0) > 0
          ? m.attackAngle
          : undefined;
      const rawFaceLeft = aimAngle !== undefined ? Math.cos(aimAngle) < 0 : m.facing === 'left';
      // All Wave 5.1B remastered monster sprites face right natively.
      const flipX = rawFaceLeft;

      entry.sprite.y = -mbob;
      entry.sprite.scale.set(
        (flipX ? -mScale : mScale) * hitPunch,
        mScale / hitPunch,
      );
      entry.sprite.rotation = mtilt;
      const isInvis = hasStatus(m.statuses, 'invisible');
      const revealedByLantern =
        isInvis &&
        hasStatus(p.statuses, 'light') &&
        Math.hypot(m.x - p.x, m.y - p.y) <= 320;
      entry.sprite.alpha = isInvis ? (revealedByLantern ? 0.58 : 0.14) : 1;
      entry.sprite.tint =
        m.hitFlashTimer > 0
          ? 0xfff3b0
          : hasStatus(m.statuses, 'chill')
            ? 0x93e6ff
            : hasStatus(m.statuses, 'burn')
              ? 0xffaa77
              : hasStatus(m.statuses, 'poison')
                ? 0x86efac
                : 0xffffff;

      // Ground contact shadow + Elite Affix / Raid Boss Phase II ground aura beneath living visible monsters
      if (!isInvis) {
        const sRad = Math.max(10, m.radius * 0.92);
        this.decalGraphics.ellipse(m.x, m.y + 6, sRad, sRad * 0.42);
        this.decalGraphics.fill({ color: 0x07050a, alpha: 0.48 });

        if (m.isTreasureGoblin) {
          const gp = 0.72 + Math.sin(sim.elapsedTime * 10 + m.id) * 0.28;
          this.decalGraphics.ellipse(m.x, m.y + 6, sRad + 10, (sRad + 10) * 0.48);
          this.decalGraphics.fill({ color: 0xfacc15, alpha: 0.26 * gp });
          this.decalGraphics.stroke({ color: 0xfef08a, width: 2.4, alpha: 0.95 * gp });
          if (emitStatusTick) {
            this.spawnParticles(m.x, m.y - 10, 2, 0xfacc15, 0xfef9c3, 45, 'spark', -45);
          }
          if (entry.eliteLabel) {
            entry.eliteLabel.text = m.goblinAlerted
              ? `★ GOBLIN • ${Math.ceil(m.goblinEscapeTimer ?? 0)}s`
              : '★ TREASURE GOBLIN';
          }
        }

        if (m.eliteAffix) {
          const hasMolten = m.eliteAffix === 'molten' || Boolean(m.eliteAffixes?.includes('molten'));
          const hasArcaneWard = m.eliteAffix === 'arcane_ward' || Boolean(m.eliteAffixes?.includes('arcane_ward'));
          const ep = 0.72 + Math.sin(sim.elapsedTime * 6 + m.id) * 0.24;
          const eCol =
            m.eliteAffix === 'vampiric'
              ? 0xef4444
              : m.eliteAffix === 'molten'
                ? 0xf97316
                : m.eliteAffix === 'hasted'
                  ? 0x38bdf8
                  : m.eliteAffix === 'teleporter'
                    ? 0xe879f9
                    : m.eliteAffix === 'shielding'
                      ? 0x22d3ee
                      : 0xc084fc;
          this.decalGraphics.ellipse(m.x, m.y + 6, sRad + 7, (sRad + 7) * 0.46);
          this.decalGraphics.fill({ color: eCol, alpha: 0.18 * ep });
          this.decalGraphics.stroke({ color: eCol, width: 2, alpha: 0.88 * ep });
          if ((m.shieldingActiveTimer ?? 0) > 0) {
            // Active 85% DR Cyan Arcane Shielding Dome!
            this.decalGraphics.circle(m.x, m.y - 12, m.radius + 14);
            this.decalGraphics.fill({ color: 0x06b6d4, alpha: 0.22 });
            this.decalGraphics.stroke({ color: 0x67e8f9, width: 2.8, alpha: 0.95 });
          }
          if (emitStatusTick && hasMolten) {
            this.spawnParticles(m.x, m.y - 6, 1, 0xf97316, 0xfef08a, 46, 'spark', -55);
          } else if (emitStatusTick && hasArcaneWard && (m.eliteShield ?? 0) > 0) {
            this.spawnParticles(m.x, m.y - 10, 1, 0xc084fc, 0xe0f2fe, 38, 'spark', -30);
          }
        }

        if (m.isBoss && m.bossPhase === 2) {
          const bp = this.reducedMotion ? 0.85 : 0.7 + Math.sin(sim.elapsedTime * 9) * 0.3;
          this.decalGraphics.ellipse(m.x, m.y + 10, sRad + 16, (sRad + 16) * 0.46);
          this.decalGraphics.fill({ color: 0xdc2626, alpha: 0.24 * bp });
          this.decalGraphics.stroke({ color: 0xfacc15, width: 2.5, alpha: 0.9 * bp });
          if ((m.phaseInvulnTimer ?? 0) > 0) {
            // Golden invulnerable roar barrier while Boss transitions into Phase II!
            this.decalGraphics.circle(m.x, m.y - 12, m.radius + 16);
            this.decalGraphics.fill({ color: 0xfacc15, alpha: 0.16 });
            this.decalGraphics.stroke({ color: 0xfef08a, width: 3, alpha: 0.95 });
          }
          if (emitStatusTick) {
            this.spawnParticles(m.x, m.y - 16, 2, 0xef4444, 0xfef08a, 78, 'spark', -70);
          }
        }

        if (emitStatusTick) {
          if (hasStatus(m.statuses, 'burn')) {
            this.spawnParticles(m.x, m.y - 10, 1, 0xf97316, 0xfef08a, 42, 'spark', -55);
          } else if (hasStatus(m.statuses, 'poison')) {
            this.spawnParticles(m.x, m.y - 8, 1, 0x22c55e, 0xbef264, 34, 'dot', -40);
          } else if (hasStatus(m.statuses, 'chill')) {
            this.spawnParticles(m.x, m.y - 8, 1, 0x38bdf8, 0xe0f2fe, 30, 'spark', -25);
          }
        }
      }

      // Classic Tibia overhead HP bar + accurately aligned red target-lock square (ZERO HP-bar collision!)
      const bar = entry.hpBar;
      bar.clear();
      if (isInvis) {
        if (entry.eliteLabel) entry.eliteLabel.visible = false;
        continue;
      }
      if (entry.eliteLabel) entry.eliteLabel.visible = true;

      const boxW = Math.max(m.radius + 7, targetHeight * 0.36);
      const boxTop = -Math.round(targetHeight * 0.72) - 4;
      const boxBot = Math.round(targetHeight * 0.24) + 2;
      const bw = m.isBoss ? 60 : m.eliteAffix ? 40 : 30;
      const by = boxTop - 10;
      const ratio = Math.max(0, m.hp / m.maxHp);
      const hpCol = ratio > 0.6 ? 0x22c55e : ratio > 0.3 ? 0xeab308 : 0xef4444;

      bar.rect(-bw / 2 - 1, by - 1, bw + 2, 5);
      bar.fill({ color: 0x0c0a0e });
      bar.rect(-bw / 2, by, bw * ratio, 3);
      bar.fill({ color: hpCol });

      // Arcane-Warded Elite violet shield bar right above HP bar!
      const hasWard = m.eliteAffix === 'arcane_ward' || Boolean(m.eliteAffixes?.includes('arcane_ward'));
      if (hasWard && (m.eliteShieldMax ?? 0) > 0 && (m.eliteShield ?? 0) > 0) {
        const sRatio = Math.max(0, Math.min(1, m.eliteShield! / m.eliteShieldMax!));
        bar.rect(-bw / 2 - 1, by - 5, bw + 2, 3.5);
        bar.fill({ color: 0x0c0a0e });
        bar.rect(-bw / 2, by - 4.5, bw * sRatio, 2.2);
        bar.fill({ color: 0xc084fc });
      }
      if (entry.eliteLabel) {
        entry.eliteLabel.x = 0;
        entry.eliteLabel.y = by - (hasWard ? 13 : 9);
      }

      // Red Tibia target-lock frame anchored strictly around sprite torso + crisp gold corner brackets
      if (p.lockedTargetId === m.id) {
        const pulse = 0.8 + Math.sin(sim.elapsedTime * 10) * 0.2;
        bar.rect(-boxW, boxTop, boxW * 2, boxBot - boxTop);
        bar.stroke({ color: 0xef4444, width: 2.2, alpha: pulse });
        const tick = 6;
        bar.moveTo(-boxW - 2, boxTop + tick);
        bar.lineTo(-boxW - 2, boxTop - 2);
        bar.lineTo(-boxW + tick, boxTop - 2);
        bar.moveTo(boxW + 2, boxTop + tick);
        bar.lineTo(boxW + 2, boxTop - 2);
        bar.lineTo(boxW - tick, boxTop - 2);
        bar.moveTo(-boxW - 2, boxBot - tick);
        bar.lineTo(-boxW - 2, boxBot + 2);
        bar.lineTo(-boxW + tick, boxBot + 2);
        bar.moveTo(boxW + 2, boxBot - tick);
        bar.lineTo(boxW + 2, boxBot + 2);
        bar.lineTo(boxW - tick, boxBot + 2);
        bar.stroke({ color: 0xfef08a, width: 1.5, alpha: 0.92 });
      } else if (Math.hypot(m.x - cursorWorld.x, m.y - cursorWorld.y) <= m.radius + 18) {
        bar.rect(-boxW, boxTop, boxW * 2, boxBot - boxTop);
        bar.stroke({ color: 0xfef08a, width: 1.5, alpha: 0.72 });
      }
    }

    // Update animated Y-sorted HD-2D wrought-iron braziers + silky-smooth radial firelight pools!
    let glowIdx = 0;
    const drawSoftGlow = (x: number, y: number, radius: number, tint: number, alpha: number) => {
      let sp = this.glowSpritePool[glowIdx];
      if (!sp) {
        sp = new Sprite(this.softGlowTex);
        sp.anchor.set(0.5);
        sp.blendMode = 'add';
        this.torchGlowLayer.addChild(sp);
        this.glowSpritePool.push(sp);
      }
      glowIdx++;
      sp.visible = true;
      sp.x = x;
      sp.y = y;
      sp.width = radius * 2;
      sp.height = radius * 2;
      sp.tint = tint;
      sp.alpha = alpha;
    };

    const torchOuterCol =
      sim.floor.biome === 'caldera'
        ? 0xe8581a
        : sim.floor.biome === 'sanctum'
          ? 0x9b59c7
          : sim.floor.biome === 'necropolis'
            ? 0x4ca896
            : 0xd96b27;
    const torchCoreCol =
      sim.floor.biome === 'sanctum'
        ? 0xe6c16c
        : sim.floor.biome === 'necropolis'
          ? 0xa7f3d0
          : 0xffcb78;
    const flameOuterCol =
      sim.floor.biome === 'necropolis'
        ? 0x2d8a7a
        : sim.floor.biome === 'sanctum'
          ? 0x8b46b5
          : 0xc85319;
    const flameCoreCol =
      sim.floor.biome === 'necropolis'
        ? 0xa7f3d0
        : sim.floor.biome === 'sanctum'
          ? 0xe9d5ff
          : 0xf2a649;

    // Subtle warm lantern rim wash around hero on damp flagstones
    const hasHeroLux = hasStatus(sim.player.statuses, 'light');
    drawSoftGlow(p.x, p.y + 4, hasHeroLux ? 185 : 112, 0xe8b96e, hasHeroLux ? 0.22 : 0.12);

    // Subtle colored ground wash beneath active shrines, cursed chests, waygates, sigils & lit crypt braziers
    for (const pr of sim.props) {
      if (pr.kind === 'barrel') continue;
      if (pr.kind === 'crypt_brazier' && pr.state === 'used') {
        const flick = 1 + Math.sin(sim.elapsedTime * 7.5 + pr.id) * 0.06;
        drawSoftGlow(pr.x, pr.y + 2, 195 * flick, 0xd4a857, 0.32 * flick);
        drawSoftGlow(pr.x, pr.y - 12, 62 * flick, 0xfef08a, 0.34 * flick);
        continue;
      }
      if (pr.state !== 'intact') continue;
      const pCol =
        pr.kind === 'shrine_mana' || pr.kind === 'waygate'
          ? 0x38bdf8
          : pr.kind === 'shrine_heal'
            ? 0x64ad7e
            : pr.kind === 'cursed_chest' || pr.kind === 'boss_bell'
              ? 0xc4362c
              : pr.kind === 'abyssal_sigil'
                ? 0xa855f7
                : pr.kind === 'tombstone'
                  ? 0x7ba7cf
                  : 0xd96b27;
      drawSoftGlow(pr.x, pr.y + 2, pr.kind === 'waygate' ? 92 : 74, pCol, 0.26);
    }

    for (const br of this.brazierEntries) {
      const flick = 1 + Math.sin(sim.elapsedTime * 8.5 + br.phase) * 0.07;
      // Silky-smooth 2-layer biome-matched radial firelight pool across nearby damp flagstones
      drawSoftGlow(br.x, br.y + 4, 152 * flick, torchOuterCol, 0.34 * flick);
      drawSoftGlow(br.x, br.y - 4, 52 * flick, torchCoreCol, 0.32 * flick);

      const fg = br.gfx;
      fg.clear();
      fg.ellipse(0, 4, 13, 6);
      fg.fill({ color: 0x070606, alpha: 0.62 });
      if (br.sprite) {
        fg.circle(0, -25, 13 * flick);
        fg.fill({ color: flameOuterCol, alpha: 0.26 * flick });
        fg.circle(Math.sin(sim.elapsedTime * 13 + br.phase) * 1.1, -27, 6.2 * flick);
        fg.fill({ color: flameCoreCol, alpha: 0.38 * flick });
        const bsc = 40 / Math.max(1, br.sprite.texture.height);
        br.sprite.scale.set(bsc, bsc * (0.985 + Math.sin(sim.elapsedTime * 11 + br.phase) * 0.025));
      } else {
        fg.rect(-5, -2, 10, 6);
        fg.fill({ color: 0x3b3544 });
        fg.stroke({ color: 0x151118, width: 1.2 });
        fg.rect(-7, -6, 14, 5);
        fg.fill({ color: 0x26212e });
        fg.stroke({ color: 0x564e63, width: 1 });
        fg.ellipse(0, -6, 6 * flick, 3.2);
        fg.fill({ color: flameOuterCol, alpha: 0.85 });
        fg.circle(0, -9, 4.2 * flick);
        fg.fill({ color: torchOuterCol, alpha: 0.9 });
        fg.circle(Math.sin(sim.elapsedTime * 14 + br.phase) * 1.2, -11, 2.2 * flick);
        fg.fill({ color: flameCoreCol, alpha: 0.98 });
      }
    }
    for (let i = glowIdx; i < this.glowSpritePool.length; i++) {
      this.glowSpritePool[i]!.visible = false;
    }

    // Reveal the HD-2D carved stone Descent Staircase once the floor Raid Boss is defeated!
    if (sim.bossDefeated && this.sprites.tileStairsDownHd && !this.descentStairsSprite) {
      const center = sim.map.getCenterPx();
      const stairs = new Sprite(this.sprites.tileStairsDownHd);
      stairs.anchor.set(0.5);
      stairs.x = center.x;
      stairs.y = center.y - 68;
      const ssc = 66 / Math.max(1, this.sprites.tileStairsDownHd.height);
      stairs.scale.set(ssc);
      this.floorLayer.addChild(stairs);
      this.descentStairsSprite = stairs;
    }

    // Remove dead monster sprites cleanly
    for (const [id, entry] of this.monsterSprites) {
      if (!activeIds.has(id)) {
        this.ySortedLayer.removeChild(entry.container);
        entry.container.destroy({ children: true });
        this.monsterSprites.delete(id);
      }
    }
  }

  private renderTempWalls(sim: GameSimulation): void {
    const g = this.tempWallGraphics;
    g.clear();
    const ts = sim.map.tileSize;
    const activeIds = new Set<number>();

    for (const w of sim.map.tempWalls) {
      activeIds.add(w.id);
      const wallTex =
        w.kind === 'wild_growth'
          ? (this.sprites.vfxBriarWall ?? this.sprites.vfxArcaneWall)
          : this.sprites.vfxArcaneWall;
      if (wallTex) {
        let s = this.tempWallSprites.get(w.id);
        if (!s) {
          s = new Sprite(wallTex);
          s.anchor.set(0.5, 0.78);
          const sc = 48 / Math.max(1, wallTex.height);
          s.scale.set(sc);
          this.ySortedLayer.addChild(s);
          this.tempWallSprites.set(w.id, s);
        }
        s.x = w.x;
        s.y = w.y + 8;
        s.zIndex = w.y + 10;
        s.tint = 0xffffff;
        s.alpha = w.remaining < 1.5 ? 0.55 + Math.sin(sim.elapsedTime * 18) * 0.3 : 0.96;
      } else {
        const pulse = 0.72 + Math.sin(sim.elapsedTime * 9 + w.id) * 0.2;
        const fillCol = w.kind === 'wild_growth' ? 0x15803d : 0x0284c7;
        const strokeCol = w.kind === 'wild_growth' ? 0x86efac : 0x7dd3fc;
        g.rect(w.tx * ts + 2, w.ty * ts - 10, ts - 4, ts + 8);
        g.fill({ color: fillCol, alpha: 0.55 * pulse });
        g.stroke({ color: strokeCol, width: 2, alpha: 0.9 });
      }
    }

    for (const [id, s] of this.tempWallSprites) {
      if (!activeIds.has(id)) {
        this.ySortedLayer.removeChild(s);
        s.destroy();
        this.tempWallSprites.delete(id);
      }
    }
  }

  private getLootTexture(itemId: string, isGold: boolean): Texture | null {
    if (isGold) return this.sprites.lootGold;
    if (itemId === 'cheese') return this.sprites.dropCheese ?? this.sprites.lootMeat;
    if (itemId === 'ham') return this.sprites.dropHam ?? this.sprites.lootMeat;
    if (itemId === 'dragon_ham') return this.sprites.dropDragonHam ?? this.sprites.lootMeat;
    if (itemId === 'meat') return this.sprites.lootMeat;
    if (itemId === 'strong_health_potion') return this.sprites.dropStrongHpPotion ?? this.sprites.dropHpPotion;
    if (itemId === 'health_potion') return this.sprites.dropHpPotion;
    if (itemId === 'strong_mana_potion') return this.sprites.dropStrongMpPotion ?? this.sprites.dropMpPotion;
    if (itemId === 'mana_potion') return this.sprites.dropMpPotion;
    if (itemId === 'rune_death') return this.sprites.dropRuneDeath;
    if (itemId === 'rune_fireball') return this.sprites.dropRuneFire;
    if (itemId === 'rune_barrier') return this.sprites.dropRuneBarrier ?? this.sprites.lootBag;
    if (itemId === 'rune_frost_nova') return this.sprites.dropRuneFrostNova ?? this.sprites.lootBag;
    if (itemId === 'rune_vitality') return this.sprites.dropRuneVitality ?? this.sprites.lootBag;
    return this.sprites.lootBag;
  }

  private renderLootDrops(sim: GameSimulation): void {
    const g = this.lootGraphics;
    g.clear();
    const pg = this.rarePillGraphics;
    pg.clear();
    const activeLootIds = new Set<number>();

    for (const drop of sim.lootDrops) {
      // Milestone 7.0A In-Run Loot Filter: hide low-tier equipment clutter while ALWAYS showing Gold, Supplies, Runes & Rare/Unique gear!
      if (!drop.isGold && this.lootFilterMode !== 'all') {
        const def = getItemDef(drop.itemId);
        if (def?.category === 'equipment' && !def.isClassUnique && def.id !== 'amulet_of_loss') {
          if (this.lootFilterMode === 'hide_common' && def.rarity === 'common') continue;
          if (this.lootFilterMode === 'rare_plus' && (def.rarity === 'common' || def.rarity === 'uncommon')) continue;
        }
      }
      activeLootIds.add(drop.id);
      // Snappy Diablo II parabolic spawn hop over first 0.28s!
      const hop = drop.age < 0.28 ? -Math.sin((drop.age / 0.28) * Math.PI) * (drop.isRare ? 22 : 14) : 0;
      const bob = hop + Math.sin(sim.elapsedTime * 4 + drop.id) * (drop.isRare ? 2.5 : 1.2);
      const tex = this.getLootTexture(drop.itemId, drop.isGold);

      // Clean dark ground contact shadow beneath every drop
      const shadowW = drop.isRare ? 12 : drop.isGold ? 7 : 8;
      g.ellipse(drop.x, drop.y + 6, shadowW, shadowW * 0.45);
      g.fill({ color: 0x09070c, alpha: 0.55 });

      if (drop.isRare) {
        // Tiered Diablo II / Tibia Vertical Loot Beam (Sapphire for Rare, Towering Amethyst-Gold for Epic/Legendary!)
        const itemDef = getItemDef(drop.itemId);
        const isEpic = itemDef?.rarity === 'epic' || itemDef?.rarity === 'legendary';
        const beamCol = isEpic ? 0xc084fc : 0x60a5fa;
        const beamCore = isEpic ? 0xfef08a : 0xbae6fd;
        const beamH = isEpic ? 92 : 64;
        const pulse = 0.78 + Math.sin(sim.elapsedTime * 6 + drop.id) * 0.22;

        g.ellipse(drop.x, drop.y + 6, (isEpic ? 20 : 16) * pulse, (isEpic ? 9.5 : 7.5) * pulse);
        g.fill({ color: beamCol, alpha: 0.28 });
        g.ellipse(drop.x, drop.y + 6, (isEpic ? 22 : 17) * pulse, (isEpic ? 10.5 : 8) * pulse);
        g.stroke({ color: beamCore, width: isEpic ? 1.8 : 1.3, alpha: 0.85 * pulse });

        // Outer luminous beam + bright inner core pillar
        g.rect(drop.x - (isEpic ? 7 : 5), drop.y - beamH, isEpic ? 14 : 10, beamH + 4);
        g.fill({ color: beamCol, alpha: 0.16 * pulse });
        g.rect(drop.x - 2.2, drop.y - beamH, 4.4, beamH + 4);
        g.fill({ color: beamCore, alpha: 0.34 * pulse });

        // Floating rare item nameplate pill (both pill & text sit inside textLayer — never splits across sprites!)
        let label = this.rareLootLabels.get(drop.id);
        if (!label) {
          const style = new TextStyle({
            fontFamily: 'Cinzel, Georgia, serif',
            fontSize: isEpic ? 11 : 10,
            fontWeight: '700',
            fill: isEpic ? '#FEF08A' : '#BAE6FD',
            stroke: { color: '#09070c', width: 3 },
          });
          label = new Text({ text: `★ ${drop.label}`, style });
          label.anchor.set(0.5);
          this.textLayer.addChild(label);
          this.rareLootLabels.set(drop.id, label);
        }
        label.x = drop.x;
        label.y = drop.y - 26 + bob * 0.6;
        const pillW = Math.max(52, label.width + 12);
        pg.rect(drop.x - pillW / 2, label.y - 7.5, pillW, 14);
        pg.fill({ color: 0x120e17, alpha: 0.9 });
        pg.stroke({ color: isEpic ? 0xf0c75e : 0x60a5fa, width: 1.2, alpha: 0.95 });
      } else if (drop.isGold && Math.sin(sim.elapsedTime * 5 + drop.id * 2.1) > 0.75) {
        // Subtle twinkle on gold heaps
        g.rect(drop.x + 3, drop.y - 6 + bob, 2.5, 2.5);
        g.fill({ color: 0xfef9c3, alpha: 0.9 });
      }

      if (tex) {
        let s = this.lootSprites.get(drop.id);
        if (!s) {
          s = new Sprite(tex);
          s.anchor.set(0.5);
          this.lootSpriteLayer.addChild(s);
          this.lootSprites.set(drop.id, s);
        }
        // Crisp HD-2D floor drop proportions
        const goldPx = Math.min(26, 18 + Math.floor(drop.count / 25));
        const targetPx = drop.isRare ? 28 : drop.isGold ? goldPx : drop.itemId.includes('potion') || drop.itemId.includes('rune') ? 22 : 21;
        const sc = targetPx / Math.max(1, tex.width);
        s.scale.set(sc);
        s.x = drop.x;
        s.y = drop.y + bob;
      } else {
        g.circle(drop.x, drop.y + bob, 4);
        g.fill({ color: hexToNum(drop.colorHex) });
      }
    }

    for (const [id, s] of this.lootSprites) {
      if (!activeLootIds.has(id)) {
        this.lootSpriteLayer.removeChild(s);
        s.destroy();
        this.lootSprites.delete(id);
      }
    }

    for (const [id, lbl] of this.rareLootLabels) {
      if (!activeLootIds.has(id)) {
        this.textLayer.removeChild(lbl);
        lbl.destroy();
        this.rareLootLabels.delete(id);
      }
    }
  }

  private renderProjectiles(sim: GameSimulation): void {
    const g = this.projectileGraphics;
    g.clear();
    const activeProjIds = new Set<number>();

    const renderSpriteProj = (
      proj: (typeof sim.projectiles)[number],
      tex: Texture,
      targetW: number,
      rotation: number,
      additive: boolean,
    ) => {
      activeProjIds.add(proj.id);
      let s = this.projectileSprites.get(proj.id);
      if (!s) {
        s = new Sprite(tex);
        s.anchor.set(0.5);
        s.blendMode = additive ? 'add' : 'normal';
        const sc = targetW / Math.max(1, tex.width);
        s.scale.set(sc);
        this.vfxSpriteLayer.addChild(s);
        this.projectileSprites.set(proj.id, s);
      }
      s.x = proj.x;
      s.y = proj.y;
      s.rotation = rotation;
    };

    for (const proj of sim.projectiles) {
      const col = hexToNum(proj.colorHex);
      const glow = hexToNum(proj.glowHex);
      const ang = Math.atan2(proj.vy, proj.vx);
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);

      if ((proj.kind === 'sd' || proj.element === 'death') && this.sprites.vfxDeathSkull) {
        renderSpriteProj(
          proj,
          this.sprites.vfxDeathSkull,
          proj.kind === 'sd' ? 32 : 26,
          Math.sin(sim.elapsedTime * 14 + proj.id) * 0.15,
          false,
        );
        g.circle(proj.x, proj.y, proj.radius + 4);
        g.fill({ color: 0x6b21a8, alpha: 0.22 });
        continue;
      }

      if (proj.element === 'ice' && this.sprites.vfxFrostShard) {
        renderSpriteProj(proj, this.sprites.vfxFrostShard, 34, ang, true);
        continue;
      }

      if ((proj.element === 'holy' || (proj.kind === 'arrow' && proj.piercing)) && this.sprites.vfxHolySpear) {
        renderSpriteProj(proj, this.sprites.vfxHolySpear, 44, ang, true);
        continue;
      }

      if (proj.kind === 'fireball' && this.sprites.vfxFirePlume) {
        renderSpriteProj(proj, this.sprites.vfxFirePlume, 32, ang + Math.PI / 2, true);
        continue;
      }

      if (proj.element === 'energy' && this.sprites.vfxLightningBolt) {
        renderSpriteProj(proj, this.sprites.vfxLightningBolt, 36, ang, true);
        continue;
      }

      if (proj.kind === 'weapon_throw' && this.sprites.vfxSteelSlash) {
        renderSpriteProj(proj, this.sprites.vfxSteelSlash, 32, sim.elapsedTime * 22 + proj.id, true);
        continue;
      }

      if (proj.kind === 'arrow') {
        // Oriented Paladin/Minotaur arrow with motion streak, wooden shaft, golden broadhead & fletching!
        g.moveTo(proj.x - cos * 22, proj.y - sin * 22);
        g.lineTo(proj.x + cos * 6, proj.y + sin * 6);
        g.stroke({ color: col, width: 2.2, alpha: 0.35 });

        g.moveTo(proj.x - cos * 11, proj.y - sin * 11);
        g.lineTo(proj.x + cos * 8, proj.y + sin * 8);
        g.stroke({ color: 0xd6b07c, width: 2, alpha: 0.95 });

        // Glowing broadhead tip
        const tipX = proj.x + cos * 11;
        const tipY = proj.y + sin * 11;
        const pX = -sin * 3.5;
        const pY = cos * 3.5;
        g.moveTo(tipX, tipY);
        g.lineTo(proj.x + cos * 4 + pX, proj.y + sin * 4 + pY);
        g.lineTo(proj.x + cos * 4 - pX, proj.y + sin * 4 - pY);
        g.closePath();
        g.fill({ color: glow });
        g.stroke({ color: col, width: 1 });
      } else {
        // Crisp mage wand/rod elemental bolt fallback with tapered luminescent streak
        g.moveTo(proj.x - cos * 18, proj.y - sin * 18);
        g.lineTo(proj.x + cos * 4, proj.y + sin * 4);
        g.stroke({ color: col, width: proj.radius * 0.9, alpha: 0.42 });
        g.circle(proj.x, proj.y, proj.radius + 2.5);
        g.fill({ color: col, alpha: 0.42 });
        g.circle(proj.x + cos * 2, proj.y + sin * 2, proj.radius * 0.68);
        g.fill({ color: glow });
      }
    }

    for (const [id, s] of this.projectileSprites) {
      if (!activeProjIds.has(id)) {
        this.vfxSpriteLayer.removeChild(s);
        s.destroy();
        this.projectileSprites.delete(id);
      }
    }
  }

  private renderSpriteVfx(dt: number): void {
    for (let i = this.spriteVfx.length - 1; i >= 0; i--) {
      const v = this.spriteVfx[i]!;
      v.age += dt;
      if (v.age >= v.maxAge) {
        v.sprite.parent?.removeChild(v.sprite);
        v.sprite.destroy();
        this.spriteVfx.splice(i, 1);
        continue;
      }
      const p = v.age / v.maxAge;
      v.sprite.x += v.vx * dt;
      v.sprite.y += v.vy * dt;
      v.sprite.rotation += v.spin * dt;
      v.sprite.scale.set(
        v.startScaleX + (v.endScaleX - v.startScaleX) * p,
        v.startScaleY + (v.endScaleY - v.startScaleY) * p,
      );
      v.sprite.alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
    }
  }

  private renderBursts(dt: number, sim?: GameSimulation): void {
    const g = this.vfxGraphics;
    g.clear();

    // Camera-wrapped atmospheric biome motes (warm catacomb dust, cold tomb ash, rising caldera embers, ritual sparks!)
    if (sim && this.ambientMotes.length > 0 && !this.reducedMotion) {
      const moteCol =
        sim.floor.biome === 'caldera'
          ? 0xde8747
          : sim.floor.biome === 'necropolis'
            ? 0x8da6a0
            : sim.floor.biome === 'sanctum'
              ? 0xb595c7
              : 0xd8b25c;
      const halfW = this.app.screen.width / (2 * this.zoom) + 90;
      const halfH = this.app.screen.height / (2 * this.zoom) + 90;
      const minX = this.cameraX - halfW;
      const maxX = this.cameraX + halfW;
      const minY = this.cameraY - halfH;
      const maxY = this.cameraY + halfH;
      const vyMult =
        sim.floor.biome === 'caldera'
          ? 2.15
          : sim.floor.biome === 'necropolis'
            ? -0.35
            : sim.floor.biome === 'sanctum'
              ? 0.72
              : 0.9;
      for (const m of this.ambientMotes) {
        m.x += (m.vx + Math.sin(sim.elapsedTime * 1.2 + m.phase) * (sim.floor.biome === 'necropolis' ? 9 : 5)) * dt;
        m.y += m.vy * vyMult * dt;
        if (m.y < minY) m.y = maxY - Math.random() * 18;
        if (m.y > maxY) m.y = minY + Math.random() * 18;
        if (m.x < minX) m.x = maxX - Math.random() * 18;
        if (m.x > maxX) m.x = minX + Math.random() * 18;
        const alpha = 0.16 + Math.sin(sim.elapsedTime * 2.4 + m.phase) * 0.11;
        if (alpha > 0.04) {
          g.circle(m.x, m.y, m.size);
          g.fill({ color: moteCol, alpha });
        }
      }
    }

    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.bursts.splice(i, 1);
        continue;
      }

      const p = b.age / b.maxAge;
      const alpha = 1 - p;

      if (b.kind === 'cone') {
        const startA = b.angle - b.spread;
        const endA = b.angle + b.spread;
        const curRange = b.range * (0.4 + p * 0.65);

        if (b.element === 'physical') {
          // Crisp steel sweeping sword crescent! Always moveTo arc start so PixiJS v8 NEVER draws a stray line from prior geometry!
          const r1 = curRange * 0.85;
          const r2 = curRange * 0.95;
          g.moveTo(b.x + Math.cos(startA) * r1, b.y + Math.sin(startA) * r1);
          g.arc(b.x, b.y, r1, startA, endA);
          g.stroke({ color: b.color, width: 10 * alpha + 2, alpha: alpha * 0.75 });
          g.moveTo(b.x + Math.cos(startA) * r2, b.y + Math.sin(startA) * r2);
          g.arc(b.x, b.y, r2, startA, endA);
          g.stroke({ color: b.glow, width: 4 * alpha + 1, alpha });
        } else if (b.element === 'energy') {
          // Branching Storm Wave lightning arcs across cone!
          g.moveTo(b.x, b.y);
          g.arc(b.x, b.y, curRange, startA, endA);
          g.closePath();
          g.fill({ color: b.color, alpha: alpha * 0.28 });
          for (let ray = -2; ray <= 2; ray++) {
            const ra = b.angle + (ray / 2) * b.spread * 0.85;
            let lx = b.x;
            let ly = b.y;
            for (let seg = 1; seg <= 5; seg++) {
              const t = seg / 5;
              const jitter = (Math.sin(seg * 13 + ray * 7 + p * 25) * 10) * (1 - t * 0.3);
              const nx = b.x + Math.cos(ra) * curRange * t - Math.sin(ra) * jitter;
              const ny = b.y + Math.sin(ra) * curRange * t + Math.cos(ra) * jitter;
              g.moveTo(lx, ly);
              g.lineTo(nx, ny);
              lx = nx;
              ly = ny;
            }
            g.stroke({ color: b.glow, width: 2.2 * alpha + 0.8, alpha });
          }
        } else {
          // Layered pixel-art Fire Wave plumes + rising ember sparks!
          g.moveTo(b.x, b.y);
          g.arc(b.x, b.y, curRange, startA, endA);
          g.closePath();
          g.fill({ color: b.color, alpha: alpha * 0.42 });
          for (let k = 0; k < 14; k++) {
            const frac = (k + 0.5) / 14;
            const fa = startA + (endA - startA) * ((k * 37) % 13) / 12;
            const dist = curRange * (0.25 + frac * 0.72);
            const fx = b.x + Math.cos(fa) * dist;
            const fy = b.y + Math.sin(fa) * dist - p * 8;
            const rad = (7 + (k % 3) * 4) * alpha + 2;
            g.circle(fx, fy, rad);
            g.fill({ color: k % 2 === 0 ? b.color : b.glow, alpha: alpha * 0.85 });
          }
        }
      } else if (b.kind === 'beam') {
        // Jagged branching pixel Lightning Beam!
        const ex = b.x + Math.cos(b.angle) * b.range;
        const ey = b.y + Math.sin(b.angle) * b.range;
        g.moveTo(b.x, b.y);
        g.lineTo(ex, ey);
        g.stroke({ color: b.color, width: b.spread * 1.15 * alpha, alpha: alpha * 0.38 });

        let lx = b.x;
        let ly = b.y;
        const perpX = -Math.sin(b.angle);
        const perpY = Math.cos(b.angle);
        for (let seg = 1; seg <= 9; seg++) {
          const t = seg / 9;
          const jag = seg === 9 ? 0 : Math.sin(seg * 17 + p * 30) * 11;
          const nx = b.x + (ex - b.x) * t + perpX * jag;
          const ny = b.y + (ey - b.y) * t + perpY * jag;
          g.moveTo(lx, ly);
          g.lineTo(nx, ny);
          lx = nx;
          ly = ny;
        }
        g.stroke({ color: b.glow, width: 4 * alpha + 1.5, alpha });
      } else if (b.kind === 'radial' || b.kind === 'aoe') {
        const r = b.range * (0.35 + p * 0.7);
        g.circle(b.x, b.y, r);
        g.fill({ color: b.color, alpha: alpha * 0.28 });
        g.stroke({ color: b.glow, width: 4 * alpha + 1.5, alpha });
        // Radial pixel sparks / steel slash trails
        for (let s = 0; s < 10; s++) {
          const a = (s * Math.PI * 2) / 10 + p * 3.5;
          const sx = b.x + Math.cos(a) * r * 0.85;
          const sy = b.y + Math.sin(a) * r * 0.85;
          g.rect(sx - 2.5, sy - 2.5, 5, 5);
        }
        g.fill({ color: b.glow, alpha: alpha * 0.9 });
      } else if (b.kind === 'slash') {
        // Snappy directional steel/elemental crescent slash arc (explicit moveTo prevents stray screen-border connector line!)
        const sweepStart = b.angle - b.spread + p * 0.35;
        const sweepEnd = b.angle + b.spread * (0.25 + p * 0.85);
        const rad = b.range * (0.78 + p * 0.24);
        const radOuter = rad + 3;
        g.moveTo(b.x + Math.cos(sweepStart) * rad, b.y + Math.sin(sweepStart) * rad);
        g.arc(b.x, b.y, rad, sweepStart, sweepEnd);
        g.stroke({ color: b.color, width: 9 * alpha + 2, alpha: alpha * 0.72 });
        const innerStart = sweepStart + 0.06;
        g.moveTo(b.x + Math.cos(innerStart) * radOuter, b.y + Math.sin(innerStart) * radOuter);
        g.arc(b.x, b.y, radOuter, innerStart, sweepEnd);
        g.stroke({ color: b.glow, width: 3.5 * alpha + 1, alpha });
      } else if (b.kind === 'muzzle') {
        const r = 4 + p * 10;
        g.circle(b.x, b.y, r * 0.55);
        g.fill({ color: b.glow, alpha: alpha * 0.85 });
        g.circle(b.x, b.y, r);
        g.stroke({ color: b.color, width: 1.8 * alpha, alpha: alpha * 0.8 });
      } else if (b.kind === 'poff') {
        // Iconic Tibia pale-blue shield-block "poff" cloud + crisp cyan shield ring!
        const r = 7 + p * 14;
        g.circle(b.x, b.y - p * 4, r * 0.95);
        g.stroke({ color: 0x38bdf8, width: 2.2 * alpha, alpha: alpha * 0.9 });
        g.circle(b.x - 5, b.y - 1 - p * 9, r * 0.58);
        g.circle(b.x + 5, b.y - 3 - p * 9, r * 0.5);
        g.circle(b.x, b.y - 6 - p * 11, r * 0.45);
        g.fill({ color: 0xe0f2fe, alpha: alpha * 0.88 });
      } else if (b.kind === 'spark') {
        // Crisp golden metallic armor-deflection spark streaks!
        g.circle(b.x, b.y, 4.5 * alpha + 1);
        g.fill({ color: 0xffffff, alpha });
        for (let s = 0; s < 7; s++) {
          const a = (s * Math.PI * 2) / 7 + 0.3;
          const d0 = 4 + p * 8;
          const d1 = 11 + p * 18;
          g.moveTo(b.x + Math.cos(a) * d0, b.y + Math.sin(a) * d0);
          g.lineTo(b.x + Math.cos(a) * d1, b.y + Math.sin(a) * d1);
        }
        g.stroke({ color: 0xfef08a, width: 2.2 * alpha + 0.7, alpha });
      } else if (b.kind === 'shield_break' || b.kind === 'magic_shatter') {
        const r = b.range * (0.4 + p * 0.85);
        g.circle(b.x, b.y, r);
        g.stroke({ color: b.color, width: 4.5 * alpha, alpha });
        g.circle(b.x, b.y, r * 0.65);
        g.stroke({ color: b.glow, width: 2.2 * alpha, alpha });
        // Flying shattered shield/crystal shards
        for (let k = 0; k < 6; k++) {
          const sa = (k * Math.PI * 2) / 6 + p * 1.4;
          const sd = 8 + p * b.range * 0.9;
          const sx = b.x + Math.cos(sa) * sd;
          const sy = b.y + Math.sin(sa) * sd;
          g.rect(sx - 2.5, sy - 2.5, 5, 5);
        }
        g.fill({ color: b.glow, alpha });
      }
    }

    // Update & render pooled combat impact / blood / status particles in one GPU pass!
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i]!;
      pt.age += dt;
      if (pt.age >= pt.maxAge) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      const alpha = 1 - pt.age / pt.maxAge;
      const sz = Math.max(1.2, pt.size * (pt.shape === 'puff' ? 0.8 + (pt.age / pt.maxAge) * 0.9 : alpha));
      if (pt.shape === 'puff') {
        g.circle(pt.x, pt.y, sz);
        g.fill({ color: pt.color, alpha: alpha * 0.72 });
      } else if (pt.shape === 'spark') {
        g.moveTo(pt.x, pt.y);
        g.lineTo(pt.x - pt.vx * 0.032, pt.y - pt.vy * 0.032);
        g.stroke({ color: pt.color, width: Math.max(1.4, sz * 0.75), alpha });
      } else {
        g.rect(pt.x - sz * 0.5, pt.y - sz * 0.5, sz, sz);
        g.fill({ color: pt.color, alpha });
      }
    }
  }

  private renderFloatingTexts(dt: number): void {
    for (let i = this.floatingLabels.length - 1; i >= 0; i--) {
      const f = this.floatingLabels[i]!;
      f.age += dt;
      if (f.age >= f.maxAge) {
        f.text.visible = false;
        if (this.floatingTextPool.length < 64) {
          this.floatingTextPool.push(f.text);
        } else {
          this.textLayer.removeChild(f.text);
          f.text.destroy();
        }
        this.floatingLabels.splice(i, 1);
        continue;
      }
      f.text.x += f.vx * dt;
      f.text.y += f.vy * dt;
      f.vy *= 0.94;
      // Elastic spawn pop over first 95ms (punchier on crits!)
      const popT = Math.min(1, f.age / 0.095);
      const sc = f.popScale + (1 - f.popScale) * popT;
      f.text.scale.set(sc);
      f.text.alpha = Math.min(1, (1 - f.age / f.maxAge) * 1.5);
    }
  }

  private renderLighting(sim: GameSimulation): void {
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const lw = Math.max(160, Math.ceil(sw * this.lightScale) + 2);
    const lh = Math.max(90, Math.ceil(sh * this.lightScale) + 2);

    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
      // Allocate a fresh offscreen canvas so PixiJS v8 never reuses the cached CanvasSource from oldTex!
      const nextCanvas = document.createElement('canvas');
      nextCanvas.width = lw;
      nextCanvas.height = lh;
      this.lightCanvas = nextCanvas;
      this.lightCtx = nextCanvas.getContext('2d')!;
      const oldTex = this.lightSprite.texture;
      this.lightSprite.texture = Texture.from(this.lightCanvas);
      oldTex.destroy(true);
    }

    const ctx = this.lightCtx;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, lw, lh);

    // Base biome-tinted ambient dungeon darkness (+ Seal of Pitch Black deep cathedral darkness!)
    const sealMods = computeSealModifiers(sim.activeSeals);
    const biomeDarkAdj = sim.floor.biome === 'caldera' ? -0.05 : 0.06;
    const effectiveDarkness = Math.min(0.92, Math.max(0.28, sim.floor.ambientDarkness + biomeDarkAdj + sealMods.darknessBonus));
    const darkRgb =
      sim.floor.biome === 'necropolis'
        ? '6, 13, 18'
        : sim.floor.biome === 'caldera'
          ? '18, 8, 6'
          : sim.floor.biome === 'sanctum'
            ? '12, 6, 18'
            : '8, 11, 14';
    ctx.fillStyle = `rgba(${darkRgb}, ${effectiveDarkness})`;
    ctx.fillRect(0, 0, lw, lh);

    // Cut soft warm radial pools for player lantern (+ utevo lux!) and wall torches
    ctx.globalCompositeOperation = 'destination-out';

    const worldToLight = (wx: number, wy: number) => {
      const sx = sw * 0.5 + (wx - this.cameraX) * this.zoom;
      const sy = sh * 0.5 + (wy - this.cameraY) * this.zoom;
      return { x: sx * this.lightScale, y: sy * this.lightScale };
    };

    const hasLux = hasStatus(sim.player.statuses, 'light');
    const playerLightRad = (hasLux ? 350 : 210) * this.zoom * this.lightScale;
    const pl = worldToLight(sim.player.x, sim.player.y);
    const pGrad = ctx.createRadialGradient(pl.x, pl.y, playerLightRad * 0.15, pl.x, pl.y, playerLightRad);
    pGrad.addColorStop(0, 'rgba(0,0,0,1)');
    pGrad.addColorStop(0.68, 'rgba(0,0,0,0.68)');
    pGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, playerLightRad, 0, Math.PI * 2);
    ctx.fill();

    // Wall torches with subtle warm flicker
    for (const torch of sim.map.torches) {
      const tl = worldToLight(torch.x, torch.y);
      const flick = 1 + Math.sin(sim.elapsedTime * 9 + torch.flickerPhase) * 0.06;
      const rad = torch.radius * 1.12 * flick * this.zoom * this.lightScale;
      if (tl.x + rad < 0 || tl.x - rad > lw || tl.y + rad < 0 || tl.y - rad > lh) continue;

      const tGrad = ctx.createRadialGradient(tl.x, tl.y, rad * 0.1, tl.x, tl.y, rad);
      tGrad.addColorStop(0, 'rgba(0,0,0,0.95)');
      tGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tGrad;
      ctx.beginPath();
      ctx.arc(tl.x, tl.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dynamic light pools for lit Floor -2 Crypt Braziers, Descent Shrine, Blood Seals, Waygates & Sigils!
    for (const pr of sim.props) {
      let worldRad = 0;
      if (pr.kind === 'descent_shrine' && pr.state === 'intact') {
        worldRad = 195 * (1 + Math.sin(sim.elapsedTime * 4.5) * 0.06);
      } else if (pr.kind === 'blood_seal') {
        worldRad = pr.state === 'used' ? 145 : 120;
      } else if (pr.kind === 'crypt_brazier' && pr.state === 'used') {
        worldRad = 215 * (1 + Math.sin(sim.elapsedTime * 7 + pr.id) * 0.05);
      } else if (pr.kind === 'waygate' && pr.state === 'intact') {
        worldRad = 128;
      } else if (pr.kind === 'abyssal_sigil') {
        worldRad = 96;
      }
      if (worldRad <= 0) continue;
      const pl2 = worldToLight(pr.x, pr.y);
      const rad = worldRad * this.zoom * this.lightScale;
      if (pl2.x + rad < 0 || pl2.x - rad > lw || pl2.y + rad < 0 || pl2.y - rad > lh) continue;
      const g2 = ctx.createRadialGradient(pl2.x, pl2.y, rad * 0.12, pl2.x, pl2.y, rad);
      g2.addColorStop(0, 'rgba(0,0,0,0.96)');
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.arc(pl2.x, pl2.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle Diablo II radial edge vignette deepening screen corners while keeping combat center razor-clear
    ctx.globalCompositeOperation = 'source-over';
    const vig = ctx.createRadialGradient(lw * 0.5, lh * 0.5, Math.min(lw, lh) * 0.34, lw * 0.5, lh * 0.5, Math.max(lw, lh) * 0.72);
    vig.addColorStop(0, `rgba(${darkRgb}, 0)`);
    vig.addColorStop(1, `rgba(${darkRgb}, 0.32)`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, lw, lh);

    // Upload updated lightmap texture with slight overscan so zero edge seam ever appears
    this.lightSprite.texture.source.update();
    this.lightSprite.x = -2;
    this.lightSprite.y = -2;
    this.lightSprite.width = sw + 4;
    this.lightSprite.height = sh + 4;
  }

  private renderObjectiveBeacons(sim: GameSimulation): void {
    const g = this.beaconGraphics;
    g.clear();
    this.beaconLabel.visible = false;

    // Priority 1: Post-boss Priestess Lyssa Sanctuary Guide portal beacon
    let targetPos: { x: number; y: number } | undefined = sim.bossDefeated && !sim.greedAltar.active
      ? sim.props.find((pr) => pr.kind === 'descent_shrine' && pr.state === 'intact')
      : undefined;
    let labelText = 'PRIESTESS LYSSA • NEXT FLOOR';
    let mainColor = 0xfef08a;
    let fillColor = 0xd4a857;

    // Priority 1b: Live Covetous Treasure Goblin off-screen beacon!
    if (!targetPos) {
      const gob = sim.monsters.find((m) => m.isTreasureGoblin && m.hp > 0);
      if (gob) {
        targetPos = gob;
        labelText = gob.goblinAlerted
          ? `TREASURE GOBLIN (${Math.ceil(gob.goblinEscapeTimer ?? 0)}s)`
          : 'TREASURE GOBLIN NEARBY!';
        mainColor = 0xfde047;
        fillColor = 0xd97706;
      }
    }

    // Priority 2: Nearest unlit Cinder Labyrinth Blood Seal
    if (!targetPos && sim.pinnacleMode === 'cinder_labyrinth' && !sim.bossSpawned) {
      let bestDist = Infinity;
      for (const pr of sim.props) {
        if (pr.kind === 'blood_seal' && pr.state === 'intact') {
          const d = Math.hypot(pr.x - sim.player.x, pr.y - sim.player.y);
          if (d < bestDist) {
            bestDist = d;
            targetPos = pr;
          }
        }
      }
      labelText = `BLOOD SEAL (${sim.labyrinthSealsLit}/4)`;
      mainColor = 0xfca5a5;
      fillColor = 0xdc2626;
    }

    if (!targetPos) return;

    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const sx = sw * 0.5 + (targetPos.x - this.cameraX) * this.zoom;
    const sy = sh * 0.5 + (targetPos.y - this.cameraY) * this.zoom;
    const padX = 88;
    const padTop = 98;
    const padBottom = 112;
    const onScreen = sx >= padX && sx <= sw - padX && sy >= padTop && sy <= sh - padBottom;
    if (onScreen) return;

    const cx = sw * 0.5;
    const cy = sh * 0.5;
    const ang = Math.atan2(sy - cy, sx - cx);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const maxDx = sw * 0.5 - padX;
    const maxDy = sh * 0.5 - Math.max(padTop, padBottom);
    const tX = Math.abs(cos) > 0.001 ? maxDx / Math.abs(cos) : 1e9;
    const tY = Math.abs(sin) > 0.001 ? maxDy / Math.abs(sin) : 1e9;
    const t = Math.min(tX, tY);
    const bx = Math.max(padX, Math.min(sw - padX, cx + cos * t));
    const by = Math.max(padTop, Math.min(sh - padBottom, cy + sin * t));

    const pulse = 0.78 + Math.sin(sim.elapsedTime * 7) * 0.22;
    const tipX = bx + cos * 16;
    const tipY = by + sin * 16;
    const baseL_X = bx - cos * 10 - sin * 11;
    const baseL_Y = by - sin * 10 + cos * 11;
    const baseR_X = bx - cos * 10 + sin * 11;
    const baseR_Y = by - sin * 10 - cos * 11;

    g.circle(bx, by, 18 * pulse);
    g.fill({ color: fillColor, alpha: 0.26 * pulse });
    g.moveTo(tipX, tipY);
    g.lineTo(baseL_X, baseL_Y);
    g.lineTo(baseR_X, baseR_Y);
    g.closePath();
    g.fill({ color: mainColor, alpha: 0.95 });
    g.stroke({ color: 0x09070c, width: 2.2, alpha: 0.95 });

    this.beaconLabel.text = labelText;
    this.beaconLabel.style.fill = mainColor === 0xfef08a ? '#FEF08A' : '#FCA5A5';
    this.beaconLabel.x = Math.max(120, Math.min(sw - 120, bx));
    this.beaconLabel.y = by + (by < sh * 0.5 ? 24 : -24);
    this.beaconLabel.visible = true;
  }

  destroy(): void {
    this.destroyed = true;
    // Destroy only our bespoke dynamic textures; preserve shared Assets-managed sprites cleanly!
    this.lightSprite.texture.destroy(true);
    this.softGlowTex.destroy(true);
    this.app.destroy(true, { children: true, texture: false });
  }
}

export { elementColor };

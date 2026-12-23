import { Application, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Direction4, VocationId } from '../data/types';
import { loadSpriteBundle, type SpriteBundle } from '../render/assetLoader';
import type { CloakAccentId } from '../storage/persistence';
import type { SanctuaryPeer, SanctuaryPresenceTransport, SanctuaryStationId } from './sanctuaryTransport';

// Full-bleed 16:9 HD-2D Ashgate Cathedral Hall coordinate space
const HALL_W = 1024;
const HALL_H = 576;

export interface SanctuaryStationZone {
  id: SanctuaryStationId;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  labelX: number;
  labelY: number;
  radius: number;
  accent: number;
}

export const SANCTUARY_STATIONS: SanctuaryStationZone[] = [
  {
    id: 'vault',
    label: 'IRON DEPOT VAULT',
    sublabel: '[E] Inspect, Pack & Sell Relics',
    x: 208,
    y: 318,
    labelX: 196,
    labelY: 238,
    radius: 78,
    accent: 0xf0c75e,
  },
  {
    id: 'merchant',
    label: 'APOTHECARY STALL',
    sublabel: '[E] Potions, Runes & Amulet',
    x: 778,
    y: 326,
    labelX: 866,
    labelY: 382,
    radius: 78,
    accent: 0x4ade80,
  },
  {
    id: 'vocation',
    label: 'ORACLE ALTAR',
    sublabel: '[E] Lv.8 Vocation & Promotions',
    x: 512,
    y: 190,
    labelX: 512,
    labelY: 112,
    radius: 82,
    accent: 0x60a5fa,
  },
  {
    id: 'forge',
    label: 'TEMPLE FORGE',
    sublabel: '[E] Vorak • Salvage & Imbue',
    x: 268,
    y: 224,
    labelX: 256,
    labelY: 112,
    radius: 68,
    accent: 0xde8747,
  },
  {
    id: 'blessings',
    label: 'BLESSINGS SHRINE',
    sublabel: '[E] Priestess Lyssa',
    x: 748,
    y: 236,
    labelX: 814,
    labelY: 96,
    radius: 76,
    accent: 0xd4a857,
  },
  {
    id: 'gauntlet',
    label: 'GAUNTLET OBELISK',
    sublabel: '[E] Warden Vael • Daily Seed & Ghosts',
    x: 794,
    y: 482,
    labelX: 800,
    labelY: 534,
    radius: 74,
    accent: 0xd4a857,
  },
  {
    id: 'stairs',
    label: 'CATACOMBS STAIRS',
    sublabel: '[E] Choose Floor & Descend',
    x: 512,
    y: 484,
    labelX: 512,
    labelY: 536,
    radius: 76,
    accent: 0xef4444,
  },
];

// Cathedral light accents aligned with painted braziers, angel shrine, forge hearth, gauntlet obelisk, and sunbeams
const CATHEDRAL_LIGHTS: Array<[number, number, number]> = [
  [512, 160, 260], // North Oracle stained-glass dais
  [248, 206, 165], // NW Temple Forge hearth
  [795, 195, 175], // NE Angelic Blessing Shrine
  [185, 315, 165], // West Vault torches
  [850, 310, 175], // East Apothecary candles
  [816, 472, 185], // SE Daily Gauntlet Obelisk & Warden Vael
  [396, 496, 148], // South-Left Catacombs brazier
  [628, 496, 148], // South-Right Catacombs brazier
  [512, 325, 290], // Central crimson carpet cross
];

interface PeerVisual {
  container: Container;
  shadow: Graphics;
  halo: Graphics;
  sprite: Sprite;
  nameTag: Text;
  speechBg: Graphics;
  speechText: Text;
}

interface DustMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
}

/**
 * Full-Bleed HD-2D Ashgate Temple Cathedral Renderer (PixiJS v8).
 * Replaces flat pixel-tile grids with our hand-painted Gothic Cathedral Hall,
 * drifting stained-glass sunbeam dust motes, full-body unclipped HD-2D NPCs
 * (Priestess Lyssa & Merchant Aldric), smooth 60fps hero movement, and crisp
 * Cinzel/Inter typography.
 */
export class SanctuaryRenderer {
  private app: Application;
  private sprites!: SpriteBundle;

  private worldRoot = new Container();
  private floorLayer = new Container();
  private wingGlowLayer = new Container();
  private ringLayer = new Graphics();
  private ySortedLayer = new Container();
  private atmosphereGraphics = new Graphics();
  private labelLayer = new Container();

  private softGlowTex: Texture;
  private wingGlowSprites: Array<{
    sprite: Sprite;
    baseAlpha: number;
    baseRadius: number;
    flickerSpeed: number;
    flickerAmp: number;
    phase: number;
  }> = [];

  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightSprite: Sprite;

  private playerContainer = new Container();
  private playerShadow = new Graphics();
  private playerHalo = new Graphics();
  private playerSprite!: Sprite;
  private playerNameTag!: Text;
  private playerSpeechBg = new Graphics();
  private playerSpeechText!: Text;
  private transformSigil: { sprite: Sprite; age: number } | null = null;
  private obeliskAuraSigil: Sprite | null = null;
  private obeliskAuraGfx: Graphics | null = null;
  playerName = 'Adventurer';
  playerNameToken?: string;
  playerTitle = '';
  playerLevel = 1;
  playerCloakAccent: CloakAccentId = 'crimson';
  playerPromoted = false;
  playerHasKarmaHalo = false;
  playerHasGauntletCrown = false;
  playerKarma = 0;
  playerBestFloor = 1;
  playerWeaponId = '';
  playerArmorId = '';
  playerCloakColor = 0xc89b3c;

  private peerVisuals = new Map<string, PeerVisual>();
  private stationPrompts = new Map<SanctuaryStationId, { bg: Graphics; text: Text }>();
  private dustMotes: DustMote[] = [];

  // Player live Cathedral coordinates (centered on the crimson-and-gold carpet cross!)
  playerX = Math.round(512 + (Math.random() - 0.5) * 120);
  playerY = Math.round(332 + (Math.random() - 0.5) * 44);
  playerFacing: Direction4 = 'down';
  playerVocation: VocationId = 'adventurer';
  private playerAnimTimer = 0;
  private playerSpeechRemaining = 0;
  private elapsed = 0;
  private zoom = 1.25;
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

    this.softGlowTex = SanctuaryRenderer.createSoftGlowTexture();

    this.worldRoot.addChild(this.floorLayer);
    this.worldRoot.addChild(this.wingGlowLayer);
    this.worldRoot.addChild(this.ringLayer);
    this.worldRoot.addChild(this.ySortedLayer);
    this.worldRoot.addChild(this.atmosphereGraphics);
    this.worldRoot.addChild(this.labelLayer);
    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.lightSprite);

    for (let i = 0; i < 44; i++) {
      this.dustMotes.push({
        x: 110 + Math.random() * (HALL_W - 220),
        y: 65 + Math.random() * (HALL_H - 130),
        vx: (Math.random() - 0.35) * 9,
        vy: -5 - Math.random() * 11,
        size: 1.2 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
      });
    }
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
    g.addColorStop(0.28, 'rgba(255, 255, 255, 0.58)');
    g.addColorStop(0.58, 'rgba(255, 255, 255, 0.18)');
    g.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return Texture.from(c);
  }

  static async create(hostEl: HTMLElement, initialVoc: VocationId): Promise<SanctuaryRenderer> {
    const app = new Application();
    await app.init({
      resizeTo: hostEl,
      background: '#08060c',
      antialias: true,
      roundPixels: false,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    app.canvas.style.display = 'block';
    app.canvas.style.cursor = 'pointer';
    hostEl.appendChild(app.canvas);

    const r = new SanctuaryRenderer(app);
    r.playerVocation = initialVoc;
    r.sprites = await loadSpriteBundle();
    r.buildCathedral();
    return r;
  }

  getCanvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  private getVocTex(v: VocationId): Texture {
    if (v === 'adventurer') return this.sprites.adventurer;
    if (v === 'sorcerer') return this.sprites.sorcerer;
    if (v === 'paladin') return this.sprites.paladin;
    if (v === 'druid') return this.sprites.druid;
    return this.sprites.knight;
  }

  setPlayerVocation(voc: VocationId): void {
    if (this.playerVocation === voc && this.playerSprite) return;
    this.playerVocation = voc;
    if (this.playerSprite) {
      this.playerSprite.texture = this.getVocTex(voc);
      const sc = 70 / Math.max(1, this.playerSprite.texture.height);
      this.playerSprite.scale.set(this.playerFacing === 'left' ? -sc : sc, sc);
    }
    if (this.sprites.vfxCastSigil) {
      if (this.transformSigil) {
        this.ySortedLayer.removeChild(this.transformSigil.sprite);
        this.transformSigil.sprite.destroy();
      }
      const s = new Sprite(this.sprites.vfxCastSigil);
      s.anchor.set(0.5);
      s.tint = 0xfef08a;
      s.blendMode = 'add';
      s.x = this.playerX;
      s.y = this.playerY + 4;
      s.zIndex = this.playerY - 2;
      this.ySortedLayer.addChild(s);
      this.transformSigil = { sprite: s, age: 0 };
    }
  }

  setPlayerIdentity(
    name: string,
    title: string,
    isPromoted: boolean,
    cloakHex?: string,
    nameToken?: string,
    hasKarmaHalo = false,
    hasGauntletCrown = false,
    meta?: {
      level?: number;
      cloakAccent?: CloakAccentId;
      karma?: number;
      bestFloor?: number;
      weaponId?: string;
      armorId?: string;
    },
  ): void {
    this.playerName = name || 'Adventurer';
    this.playerNameToken = nameToken;
    this.playerTitle = title;
    this.playerPromoted = isPromoted;
    this.playerHasKarmaHalo = hasKarmaHalo;
    this.playerHasGauntletCrown = hasGauntletCrown;
    if (meta) {
      if (meta.level !== undefined) this.playerLevel = meta.level;
      if (meta.cloakAccent !== undefined) this.playerCloakAccent = meta.cloakAccent;
      if (meta.karma !== undefined) this.playerKarma = meta.karma;
      if (meta.bestFloor !== undefined) this.playerBestFloor = meta.bestFloor;
      if (meta.weaponId !== undefined) this.playerWeaponId = meta.weaponId;
      if (meta.armorId !== undefined) this.playerArmorId = meta.armorId;
    }
    if (cloakHex) {
      const parsed = Number.parseInt(cloakHex.replace('#', ''), 16);
      if (!Number.isNaN(parsed)) this.playerCloakColor = parsed;
    }
    if (this.playerNameTag) {
      this.playerNameTag.text = title ? `${this.playerName}\n<${title}>` : this.playerName;
    }
  }

  showPlayerSpeech(text: string): void {
    this.playerSpeechText.text = text;
    this.playerSpeechRemaining = 5.2;
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const cx = this.app.screen.width * 0.5;
    const cy = this.app.screen.height * 0.5;
    const camX = HALL_W * 0.5;
    const camY = HALL_H * 0.5;
    return {
      x: camX + (sx - cx) / this.zoom,
      y: camY + (sy - cy) / this.zoom,
    };
  }

  pickStationAtScreen(sx: number, sy: number): SanctuaryStationId | null {
    const w = this.screenToWorld(sx, sy);
    for (const st of SANCTUARY_STATIONS) {
      if (
        Math.hypot(w.x - st.x, w.y - st.y) <= st.radius + 18 ||
        Math.hypot(w.x - st.labelX, w.y - st.labelY) <= 56
      ) {
        return st.id;
      }
    }
    return null;
  }

  pickPeerAtScreen(sx: number, sy: number, peers: SanctuaryPeer[]): SanctuaryPeer | null {
    const w = this.screenToWorld(sx, sy);
    let best: SanctuaryPeer | null = null;
    let bestDist = 42;
    for (const peer of peers) {
      if (peer.isNpc) continue;
      const d = Math.hypot(w.x - peer.x, w.y - (peer.y - 26));
      if (d < bestDist) {
        bestDist = d;
        best = peer;
      }
    }
    return best;
  }

  getNearestStation(): SanctuaryStationZone | null {
    let best: SanctuaryStationZone | null = null;
    let bestDist = Infinity;
    for (const st of SANCTUARY_STATIONS) {
      const d = Math.hypot(this.playerX - st.x, this.playerY - st.y);
      if (d <= st.radius + 16 && d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }

  private buildCathedral(): void {
    // Full-bleed hand-painted HD-2D Ashgate Cathedral Hall!
    if (this.sprites.cathedralBg) {
      const bg = new Sprite(this.sprites.cathedralBg);
      bg.x = 0;
      bg.y = 0;
      bg.width = HALL_W;
      bg.height = HALL_H;
      this.floorLayer.addChild(bg);
    } else {
      const fallback = new Graphics();
      fallback.rect(0, 0, HALL_W, HALL_H);
      fallback.fill({ color: 0x16111c });
      this.floorLayer.addChild(fallback);
    }

    // Wing-specific additive Cathedral lighting pools (Oracle sunbeams, Forge hearth, Shrine candles, Vault lantern, Apothecary emerald, Stairwell crimson updraft!)
    const wingPools: Array<{
      x: number;
      y: number;
      radius: number;
      tint: number;
      alpha: number;
      speed: number;
      amp: number;
      phase: number;
    }> = [
      { x: 512, y: 158, radius: 190, tint: 0x93c5fd, alpha: 0.16, speed: 1.4, amp: 0.05, phase: 0.2 }, // North Oracle stained-glass light
      { x: 234, y: 198, radius: 150, tint: 0xf97316, alpha: 0.24, speed: 9.2, amp: 0.11, phase: 1.1 }, // NW Forge flickering molten hearth
      { x: 780, y: 204, radius: 148, tint: 0xf0c75e, alpha: 0.19, speed: 3.1, amp: 0.06, phase: 2.3 }, // NE Angel Shrine warm candlelight
      { x: 196, y: 318, radius: 132, tint: 0xd98a3b, alpha: 0.16, speed: 5.4, amp: 0.07, phase: 3.5 }, // West Depot Vault lantern
      { x: 822, y: 318, radius: 128, tint: 0x4ade80, alpha: 0.13, speed: 2.4, amp: 0.05, phase: 4.1 }, // East Apothecary alchemical glint
      { x: 822, y: 468, radius: 144, tint: 0xd4a857, alpha: 0.17, speed: 2.8, amp: 0.08, phase: 5.2 }, // SE Gauntlet Obelisk gold pulse
      { x: 512, y: 496, radius: 146, tint: 0xdc2626, alpha: 0.18, speed: 4.6, amp: 0.09, phase: 0.8 }, // South Catacombs stairwell crimson updraft
    ];
    for (const wp of wingPools) {
      const sp = new Sprite(this.softGlowTex);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      sp.x = wp.x;
      sp.y = wp.y;
      sp.width = wp.radius * 2;
      sp.height = wp.radius * 2;
      sp.tint = wp.tint;
      sp.alpha = wp.alpha;
      this.wingGlowLayer.addChild(sp);
      this.wingGlowSprites.push({
        sprite: sp,
        baseAlpha: wp.alpha,
        baseRadius: wp.radius,
        flickerSpeed: wp.speed,
        flickerAmp: wp.amp,
        phase: wp.phase,
      });
    }

    // Ornate gilded station signplates positioned cleanly over each architectural landmark
    for (const st of SANCTUARY_STATIONS) {
      const bg = new Graphics();
      const lbl = new Text({
        text: st.label,
        style: new TextStyle({
          fontFamily: 'Cinzel, Georgia, serif',
          fontSize: 11.5,
          fontWeight: '700',
          fill: '#ebe1cd',
          stroke: { color: '#090807', width: 3.2 },
          align: 'center',
          letterSpacing: 1.0,
        }),
      });
      lbl.anchor.set(0.5);
      lbl.x = st.labelX;
      lbl.y = st.labelY;
      this.labelLayer.addChild(bg);
      this.labelLayer.addChild(lbl);
      this.stationPrompts.set(st.id, { bg, text: lbl });
    }

    // Physical Y-Sorted Cathedral Station Landmarks: Molten Temple Forge & Sunken Gauntlet Obelisk!
    if (this.sprites.templeForgeAnvil) {
      const forgeWrap = new Container();
      const shadow = new Graphics();
      shadow.ellipse(0, 6, 46, 15);
      shadow.fill({ color: 0x070606, alpha: 0.62 });
      const sp = new Sprite(this.sprites.templeForgeAnvil);
      sp.anchor.set(0.5, 0.84);
      const sc = 98 / Math.max(1, sp.texture.height);
      sp.scale.set(sc);
      forgeWrap.addChild(shadow, sp);
      forgeWrap.x = 228;
      forgeWrap.y = 212;
      forgeWrap.zIndex = 212;
      this.ySortedLayer.addChild(forgeWrap);
    }

    if (this.sprites.gauntletObelisk) {
      const obWrap = new Container();
      const shadow = new Graphics();
      shadow.ellipse(0, 5, 34, 13);
      shadow.fill({ color: 0x070606, alpha: 0.68 });
      const auraGfx = new Graphics();
      this.obeliskAuraGfx = auraGfx;
      obWrap.addChild(shadow, auraGfx);

      if (this.sprites.vfxCastSigil) {
        const sigil = new Sprite(this.sprites.vfxCastSigil);
        sigil.anchor.set(0.5);
        sigil.y = 4;
        const ssc = 96 / Math.max(1, sigil.texture.width);
        sigil.scale.set(ssc, ssc * 0.44);
        sigil.tint = 0xe6be63;
        sigil.blendMode = 'add';
        sigil.alpha = 0.42;
        this.obeliskAuraSigil = sigil;
        obWrap.addChild(sigil);
      }

      const sp = new Sprite(this.sprites.gauntletObelisk);
      sp.anchor.set(0.5, 0.88);
      const sc = 114 / Math.max(1, sp.texture.height);
      sp.scale.set(sc);
      obWrap.addChild(sp);
      obWrap.x = 822;
      obWrap.y = 478;
      obWrap.zIndex = 478;
      this.ySortedLayer.addChild(obWrap);
    }

    // Player Hero Container + Contact Shadow + Cloak/Promotion Aura + Crisp Inter Nameplate
    this.playerSprite = new Sprite(this.getVocTex(this.playerVocation));
    this.playerSprite.anchor.set(0.5, 0.84);
    const psc = 70 / Math.max(1, this.playerSprite.texture.height);
    this.playerSprite.scale.set(psc);

    this.playerNameTag = new Text({
      text: this.playerTitle ? `${this.playerName}\n<${this.playerTitle}>` : this.playerName,
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
        fontSize: 10.5,
        fontWeight: '700',
        fill: '#86efac',
        stroke: { color: '#09070c', width: 3.5 },
        align: 'center',
      }),
    });
    this.playerNameTag.anchor.set(0.5);
    this.playerNameTag.y = -68;

    this.playerSpeechText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
        fontSize: 10,
        fontWeight: '600',
        fill: '#ebe1cd',
        stroke: { color: '#090807', width: 2.5 },
        wordWrap: true,
        wordWrapWidth: 210,
        align: 'center',
      }),
    });
    this.playerSpeechText.anchor.set(0.5, 1);
    this.playerSpeechText.y = -84;

    this.playerContainer.addChild(this.playerShadow);
    this.playerContainer.addChild(this.playerHalo);
    this.playerContainer.addChild(this.playerSprite);
    this.playerContainer.addChild(this.playerNameTag);
    this.playerContainer.addChild(this.playerSpeechBg);
    this.playerContainer.addChild(this.playerSpeechText);
    this.ySortedLayer.addChild(this.playerContainer);
  }

  tickAndRender(
    dt: number,
    moveX: number,
    moveY: number,
    transport: SanctuaryPresenceTransport,
  ): void {
    if (this.destroyed) return;
    this.elapsed += dt;

    // 1. Fluid 60fps WASD Cathedral Movement (clamped cleanly inside the Cathedral flagstones)
    const len = Math.hypot(moveX, moveY);
    if (len > 0.01) {
      const speed = 175;
      const nx = moveX / len;
      const ny = moveY / len;
      this.playerX = Math.max(176, Math.min(868, this.playerX + nx * speed * dt));
      this.playerY = Math.max(178, Math.min(508, this.playerY + ny * speed * dt));
      this.playerFacing = Math.abs(nx) >= Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : ny > 0 ? 'down' : 'up';
      this.playerAnimTimer += dt;
    }

    const bob = len > 0.01 ? Math.abs(Math.sin(this.playerAnimTimer * 10)) * 3.8 : Math.sin(this.elapsed * 2.8) * 0.9;
    const tilt = len > 0.01 ? Math.sin(this.playerAnimTimer * 10) * 0.045 : 0;
    const sc = 70 / Math.max(1, this.playerSprite.texture.height);
    this.playerContainer.x = this.playerX;
    this.playerContainer.y = this.playerY;
    this.playerContainer.zIndex = this.playerY;
    this.playerSprite.y = -bob;
    this.playerSprite.rotation = tilt;
    this.playerSprite.scale.set(this.playerFacing === 'left' ? -sc : sc, sc);

    // Contact shadow + Cloak/Promotion ground aura
    this.playerShadow.clear();
    this.playerShadow.ellipse(0, 2, 20, 8);
    this.playerShadow.fill({ color: 0x06040a, alpha: 0.58 });

    this.playerHalo.clear();
    const gp = 0.45 + Math.sin(this.elapsed * 3.8) * 0.2;
    this.playerHalo.ellipse(0, 2, 24, 10);
    this.playerHalo.stroke({
      color: this.playerPromoted || this.playerHasKarmaHalo ? 0xf0c75e : this.playerCloakColor,
      width: this.playerPromoted || this.playerHasKarmaHalo ? 2.2 : 1.4,
      alpha: this.playerPromoted || this.playerHasKarmaHalo ? gp + 0.25 : gp * 0.75,
    });
    if (this.playerHasKarmaHalo) {
      const haloY = -62 - bob + Math.sin(this.elapsed * 2.8) * 2.2;
      this.playerHalo.ellipse(0, haloY, 15, 4.5);
      this.playerHalo.stroke({ color: 0xfef08a, width: 2.4, alpha: 0.85 + Math.sin(this.elapsed * 5) * 0.12 });
      this.playerHalo.ellipse(0, haloY, 19, 6.2);
      this.playerHalo.stroke({ color: 0xfacc15, width: 1.0, alpha: 0.42 });
    }
    // 24h Daily Sunken Gauntlet Champion Crown Aura (gleaming 3-point golden crown above hero!)
    if (this.playerHasGauntletCrown) {
      const cy = (this.playerHasKarmaHalo ? -74 : -64) - bob + Math.sin(this.elapsed * 3.2) * 2.0;
      const g = this.playerHalo;
      g.moveTo(-10, cy + 4);
      g.lineTo(-12, cy - 5);
      g.lineTo(-5, cy - 1);
      g.lineTo(0, cy - 9);
      g.lineTo(5, cy - 1);
      g.lineTo(12, cy - 5);
      g.lineTo(10, cy + 4);
      g.closePath();
      g.fill({ color: 0xfacc15, alpha: 0.94 });
      g.stroke({ color: 0xfef9c3, width: 1.4, alpha: 0.98 });
    }

    // Sync local player over WebSocket multiplayer transport (including prestige cosmetics & inspect gear!)
    transport.syncLocalPlayer({
      name: this.playerName,
      nameToken: this.playerNameToken,
      title: this.playerTitle,
      vocationId: this.playerVocation,
      level: this.playerLevel,
      cloakAccent: this.playerCloakAccent,
      isPromoted: this.playerPromoted,
      hasKarmaHalo: this.playerHasKarmaHalo,
      hasGauntletCrown: this.playerHasGauntletCrown,
      karma: this.playerKarma,
      bestFloor: this.playerBestFloor,
      weaponId: this.playerWeaponId,
      armorId: this.playerArmorId,
      x: this.playerX,
      y: this.playerY,
      facing: this.playerFacing,
      isMoving: len > 0.01,
    });

    // Keep local nameplate & speech bubble cleanly above Karma Halo / Gauntlet Crown!
    const crownClearance =
      this.playerHasKarmaHalo && this.playerHasGauntletCrown
        ? -92
        : this.playerHasKarmaHalo || this.playerHasGauntletCrown
          ? -82
          : -68;
    this.playerNameTag.y = crownClearance;
    this.playerSpeechText.y = crownClearance - 16;

    if (this.playerSpeechRemaining > 0) {
      this.playerSpeechRemaining = Math.max(0, this.playerSpeechRemaining - dt);
      this.playerSpeechText.visible = true;
      this.playerSpeechBg.clear();
      const b = this.playerSpeechText.getLocalBounds();
      this.playerSpeechBg.roundRect(-b.width / 2 - 8, this.playerSpeechText.y - b.height - 5, b.width + 16, b.height + 10, 4);
      this.playerSpeechBg.fill({ color: 0x0e0c0a, alpha: 0.88 });
      this.playerSpeechBg.stroke({ color: 0xb99149, width: 1.2, alpha: 0.9 });
    } else {
      this.playerSpeechText.visible = false;
      this.playerSpeechBg.clear();
    }

    if (this.transformSigil) {
      this.transformSigil.age += dt;
      this.transformSigil.sprite.x = this.playerX;
      this.transformSigil.sprite.y = this.playerY + 2;
      this.transformSigil.sprite.rotation += dt * 4.2;
      const prog = this.transformSigil.age / 0.7;
      const ssc = (96 / Math.max(1, this.transformSigil.sprite.texture.width)) * (0.7 + prog * 0.55);
      this.transformSigil.sprite.scale.set(ssc);
      this.transformSigil.sprite.alpha = Math.max(0, 1 - prog);
      if (prog >= 1) {
        this.ySortedLayer.removeChild(this.transformSigil.sprite);
        this.transformSigil.sprite.destroy();
        this.transformSigil = null;
      }
    }

    // 2. Tick & Render Full-Body HD-2D NPCs (Priestess Lyssa & Merchant Aldric) + Live/Ambient Heroes
    transport.tick(dt);
    const peers = transport.getPeers();
    const seenIds = new Set<string>();
    for (const peer of peers) {
      seenIds.add(peer.id);
      let vis = this.peerVisuals.get(peer.id);
      if (!vis) {
        const container = new Container();
        const shadow = new Graphics();
        const halo = new Graphics();
        const peerTex =
          peer.id === 'npc_lyssa'
            ? this.sprites.priestess_lyssa
            : peer.id === 'npc_aldric'
              ? this.sprites.merchant_aldric
              : peer.id === 'npc_vorak'
                ? this.sprites.blacksmith_vorak
                : peer.id === 'npc_chronicler'
                  ? this.sprites.gauntlet_chronicler
                  : this.getVocTex(peer.vocationId);
        const sprite = new Sprite(peerTex);
        sprite.anchor.set(0.5, 0.86);
        const nameTag = new Text({
          text: peer.title ? `${peer.name}\n<${peer.title}>` : peer.name,
          style: new TextStyle({
            fontFamily: peer.isNpc ? 'Cinzel, Georgia, serif' : 'Plus Jakarta Sans, system-ui, sans-serif',
            fontSize: peer.isNpc ? 11 : 10,
            fontWeight: '700',
            fill: peer.isNpc ? '#e4d5bc' : peer.isRemotePlayer ? '#72b586' : '#7ba7cf',
            stroke: { color: '#090807', width: 3.5 },
            align: 'center',
          }),
        });
        nameTag.anchor.set(0.5);
        nameTag.y = peer.isNpc ? -78 : -68;
        const speechBg = new Graphics();
        const speechText = new Text({
          text: '',
          style: new TextStyle({
            fontFamily: 'Plus Jakarta Sans, system-ui, sans-serif',
            fontSize: 9.5,
            fontWeight: '600',
            fill: '#ebe1cd',
            stroke: { color: '#090807', width: 2.5 },
            wordWrap: true,
            wordWrapWidth: 205,
            align: 'center',
          }),
        });
        speechText.anchor.set(0.5, 1);
        speechText.y = -88;
        container.addChild(shadow, halo, sprite, nameTag, speechBg, speechText);
        this.ySortedLayer.addChild(container);
        vis = { container, shadow, halo, sprite, nameTag, speechBg, speechText };
        this.peerVisuals.set(peer.id, vis);
      }

      if (!peer.isNpc) {
        const wantedTex = this.getVocTex(peer.vocationId);
        if (vis.sprite.texture !== wantedTex) vis.sprite.texture = wantedTex;
        const lvTag =
          peer.level && peer.level > 0 && !peer.name.includes('Lv.') ? ` [Lv.${peer.level}]` : '';
        const wantedLabel = peer.title ? `${peer.name}${lvTag}\n<${peer.title}>` : `${peer.name}${lvTag}`;
        if (vis.nameTag.text !== wantedLabel) vis.nameTag.text = wantedLabel;
      }

      const targetH = peer.isNpc ? 78 : 68;
      const psc = targetH / Math.max(1, vis.sprite.texture.height);
      const pbob = peer.isMoving
        ? Math.abs(Math.sin(peer.animTimer * 9)) * 3.2
        : Math.sin(this.elapsed * 2.5 + peer.x * 0.02) * 0.8;
      vis.container.x = peer.x;
      vis.container.y = peer.y;
      vis.container.zIndex = peer.y;
      vis.sprite.y = -pbob;
      vis.sprite.scale.set(peer.facing === 'left' ? -psc : psc, psc);

      vis.shadow.clear();
      vis.shadow.ellipse(0, 2, peer.isNpc ? 22 : 19, 7.5);
      vis.shadow.fill({ color: 0x06040a, alpha: 0.56 });

      vis.halo.clear();
      if (peer.isNpc) {
        const np = 0.28 + Math.sin(this.elapsed * 3.2) * 0.12;
        vis.halo.ellipse(0, 2, 24, 9);
        vis.halo.stroke({
          color:
            peer.id === 'npc_lyssa' || peer.id === 'npc_chronicler'
              ? 0xd4a857
              : peer.id === 'npc_vorak'
                ? 0xc85319
                : 0x5b9a72,
          width: 1.4,
          alpha: np,
        });
      } else {
        const cloakTint =
          peer.cloakAccent === 'sapphire'
            ? 0x3b82f6
            : peer.cloakAccent === 'emerald'
              ? 0x22c55e
              : peer.cloakAccent === 'amber'
                ? 0xf59e0b
                : peer.cloakAccent === 'obsidian'
                  ? 0x8b5cf6
                  : 0xc85346;
        vis.halo.ellipse(0, 2, 21, 8.2);
        vis.halo.stroke({ color: cloakTint, width: 1.2, alpha: 0.42 });

        if (peer.isPromoted || peer.hasKarmaHalo) {
          const gp2 = 0.55 + Math.sin(this.elapsed * 4.5) * 0.2;
          vis.halo.ellipse(0, 2, 24, 9.8);
          vis.halo.stroke({ color: 0xfacc15, width: 1.8, alpha: gp2 });
        }
        if (peer.hasGauntletCrown) {
          const cy = -74 + Math.sin(this.elapsed * 3.4) * 1.8;
          vis.halo.moveTo(-7, cy + 4);
          vis.halo.lineTo(-8, cy - 3);
          vis.halo.lineTo(-3, cy + 1);
          vis.halo.lineTo(0, cy - 5);
          vis.halo.lineTo(3, cy + 1);
          vis.halo.lineTo(8, cy - 3);
          vis.halo.lineTo(7, cy + 4);
          vis.halo.closePath();
          vis.halo.fill({ color: 0xfacc15, alpha: 0.94 });
          vis.halo.stroke({ color: 0xfef9c3, width: 1.2, alpha: 0.98 });
          vis.nameTag.y = -88;
        } else {
          vis.nameTag.y = -68;
        }
      }

      if (peer.speechText && peer.speechRemaining > 0) {
        // Keep Merchant Aldric & Blacksmith Vorak barks cleanly below their stations so they never clip plaques!
        const flipBelow = peer.y < 230 || peer.id === 'npc_aldric' || peer.id === 'npc_vorak';
        const hasTitle = Boolean(peer.title);
        const bubbleY = flipBelow
          ? 18
          : peer.isNpc
            ? -94
            : peer.hasGauntletCrown
              ? -106
              : hasTitle
                ? -92
                : -82;
        vis.speechText.anchor.set(0.5, flipBelow ? 0 : 1);
        vis.speechText.y = bubbleY;
        vis.speechText.text = peer.speechText;
        vis.speechText.visible = true;
        vis.speechBg.clear();
        const b = vis.speechText.getLocalBounds();
        const bgTop = flipBelow ? bubbleY - 4 : bubbleY - b.height - 5;
        vis.speechBg.roundRect(-b.width / 2 - 8, bgTop, b.width + 16, b.height + 10, 4);
        vis.speechBg.fill({ color: 0x0e0c0a, alpha: 0.88 });
        vis.speechBg.stroke({
          color: peer.isNpc ? 0xd4a857 : 0x7ba7cf,
          width: 1.2,
          alpha: 0.9,
        });
      } else {
        vis.speechText.visible = false;
        vis.speechBg.clear();
      }
    }

    for (const [id, vis] of this.peerVisuals) {
      if (!seenIds.has(id)) {
        this.ySortedLayer.removeChild(vis.container);
        vis.container.destroy({ children: true });
        this.peerVisuals.delete(id);
      }
    }

    // 3. Soft Glowing Station Proximity Rings & Ornate Signplate Backdrops
    const rg = this.ringLayer;
    rg.clear();
    const nearest = this.getNearestStation();

    for (const st of SANCTUARY_STATIONS) {
      const active = nearest?.id === st.id;
      const pulse = 0.65 + Math.sin(this.elapsed * 4.2) * 0.25;
      rg.ellipse(st.x, st.y + 4, active ? 42 : 28, active ? 16 : 10);
      rg.fill({ color: st.accent, alpha: active ? 0.16 : 0.03 * pulse });
      rg.stroke({ color: st.accent, width: active ? 2.2 : 1.1, alpha: active ? 0.92 : 0.22 * pulse });

      const entry = this.stationPrompts.get(st.id);
      if (entry) {
        entry.text.text = active ? `${st.label}\n${st.sublabel}` : st.label;
        const b = entry.text.getLocalBounds();
        entry.bg.clear();
        const pw = b.width + 18;
        const ph = b.height + 8;
        entry.bg.roundRect(st.labelX - pw / 2, st.labelY - ph / 2, pw, ph, 2);
        entry.bg.fill({ color: 0x0d0b0a, alpha: active ? 0.94 : 0.78 });
        entry.bg.stroke({
          color: active ? st.accent : 0x7c5e32,
          width: active ? 1.6 : 1,
          alpha: active ? 0.95 : 0.72,
        });
      }
    }

    // Animate wing-specific additive Cathedral lighting pools (hearth flicker, candle breathing, sunbeam shimmer!)
    for (const wp of this.wingGlowSprites) {
      const f = 1 + Math.sin(this.elapsed * wp.flickerSpeed + wp.phase) * wp.flickerAmp;
      wp.sprite.alpha = wp.baseAlpha * f;
      const d = wp.baseRadius * 2 * (0.97 + f * 0.03);
      wp.sprite.width = d;
      wp.sprite.height = d;
    }

    // 4. Drifting Warm Cathedral Sunbeam Dust Motes, Forge Sparks & Shrine Incense Wisps
    const ag = this.atmosphereGraphics;
    ag.clear();
    for (const m of this.dustMotes) {
      m.x += (m.vx + Math.sin(this.elapsed * 0.9 + m.phase) * 4) * dt;
      m.y += m.vy * dt;
      if (m.y < 52) {
        m.y = HALL_H - 52;
        m.x = 120 + Math.random() * (HALL_W - 240);
      }
      if (m.x < 80) m.x = HALL_W - 80;
      if (m.x > HALL_W - 80) m.x = 80;
      const a = 0.16 + Math.sin(this.elapsed * 2.2 + m.phase) * 0.14;
      if (a > 0.04) {
        const isForgeSpark = m.x < 310 && m.y < 270;
        const isShrineWisp = m.x > 710 && m.y < 265;
        const moteCol = isForgeSpark ? 0xf97316 : isShrineWisp ? 0xebe1cd : 0xe6be63;
        ag.circle(m.x, m.y, isForgeSpark ? m.size * 0.9 : m.size);
        ag.fill({ color: moteCol, alpha: a });
      }
    }

    // Pulse & slowly rotate the Gauntlet Obelisk's engraved golden-spectral floor rune aura
    if (this.obeliskAuraGfx) {
      const p = 0.5 + Math.sin(this.elapsed * 2.6) * 0.5;
      this.obeliskAuraGfx.clear();
      this.obeliskAuraGfx.ellipse(0, 4, 42, 17);
      this.obeliskAuraGfx.fill({ color: 0xd4a857, alpha: 0.08 + p * 0.05 });
      this.obeliskAuraGfx.stroke({ color: 0xd4a857, width: 1.3, alpha: 0.42 + p * 0.25 });
      this.obeliskAuraGfx.ellipse(0, 4, 30, 12);
      this.obeliskAuraGfx.stroke({ color: 0xfef08a, width: 1.0, alpha: 0.34 + p * 0.22 });
    }
    if (this.obeliskAuraSigil) {
      this.obeliskAuraSigil.rotation += dt * 0.42;
      this.obeliskAuraSigil.alpha = 0.34 + Math.sin(this.elapsed * 2.6) * 0.12;
    }

    // Warm shimmer halos on twin Catacombs braziers + NW Forge hearth coals + SE Gauntlet obelisk runes
    for (const [bx, by, outerCol, innerCol] of [
      [396, 496, 0xc85319, 0xf2a649],
      [628, 496, 0xc85319, 0xf2a649],
      [220, 178, 0xc85319, 0xf2a649],
      [822, 434, 0xd4a857, 0xfef08a],
    ] as Array<[number, number, number, number]>) {
      const f = 1 + Math.sin(this.elapsed * 9 + bx) * 0.12;
      ag.circle(bx, by, 18 * f);
      ag.fill({ color: outerCol, alpha: 0.15 });
      ag.circle(bx, by, 8 * f);
      ag.fill({ color: innerCol, alpha: 0.22 });
    }

    // 5. Fit Full-Bleed Cathedral Hall seamlessly inside ANY viewport aspect ratio (zero black bars!)
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const coverScale = Math.max(sw / HALL_W, sh / HALL_H);
    const containScale = Math.min((sw * 0.99) / HALL_W, (sh * 0.97) / HALL_H);
    // Blend toward contain so all 5 stations stay completely visible on desktop & mobile!
    this.zoom = Math.max(0.62, Math.min(1.85, Math.max(containScale, coverScale * 0.92)));
    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.x = sw * 0.5 - HALL_W * 0.5 * this.zoom;
    this.worldRoot.y = sh * 0.5 - HALL_H * 0.5 * this.zoom;

    // 6. Gentle Warm Volumetric Vignette (keeps Cathedral artwork bright & luminous!)
    const lightScale = 0.25;
    const lw = Math.max(160, Math.ceil(sw * lightScale) + 2);
    const lh = Math.max(90, Math.ceil(sh * lightScale) + 2);
    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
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
    ctx.fillStyle = 'rgba(9, 8, 7, 0.36)';
    ctx.fillRect(0, 0, lw, lh);
    ctx.globalCompositeOperation = 'destination-out';

    const w2l = (wx: number, wy: number) => ({
      x: (this.worldRoot.x + wx * this.zoom) * lightScale,
      y: (this.worldRoot.y + wy * this.zoom) * lightScale,
    });

    const lights: Array<[number, number, number]> = [
      ...CATHEDRAL_LIGHTS,
      [this.playerX, this.playerY, 210],
    ];

    for (const [lx, ly, radWorld] of lights) {
      const p = w2l(lx, ly);
      const r = radWorld * this.zoom * lightScale;
      const grad = ctx.createRadialGradient(p.x, p.y, r * 0.12, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,0.92)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.lightSprite.texture.source.update();
    this.lightSprite.x = -2;
    this.lightSprite.y = -2;
    this.lightSprite.width = sw + 4;
    this.lightSprite.height = sh + 4;
  }

  destroy(): void {
    this.destroyed = true;
    this.lightSprite.texture.destroy(true);
    this.softGlowTex.destroy(true);
    this.app.destroy(true, { children: true, texture: false });
  }
}

import { Application, Assets, Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Direction4, VocationId } from '../data/types';
import { loadSpriteBundle, type SpriteBundle } from '../render/assetLoader';
import type { SanctuaryPresenceTransport, SanctuaryStationId } from './sanctuaryTransport';

const TILE_SIZE = 32;
const MAP_W = 24; // 768px
const MAP_H = 16; // 512px

export interface SanctuaryStationZone {
  id: SanctuaryStationId;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  radius: number;
  accent: number;
}

export const SANCTUARY_STATIONS: SanctuaryStationZone[] = [
  {
    id: 'vault',
    label: 'IRON DEPOT VAULT',
    sublabel: '[E] Pack Relics • RMB Sell',
    x: 132,
    y: 256,
    radius: 68,
    accent: 0xf0c75e,
  },
  {
    id: 'merchant',
    label: 'SUPPLY STALL',
    sublabel: '[E] Potions, Runes & AoL',
    x: 618,
    y: 256,
    radius: 74,
    accent: 0x4ade80,
  },
  {
    id: 'vocation',
    label: 'VOCATION ALTAR',
    sublabel: '[E] Class & Promotions',
    x: 384,
    y: 126,
    radius: 78,
    accent: 0x60a5fa,
  },
  {
    id: 'blessings',
    label: 'BLESSINGS SHRINE',
    sublabel: '[E] Priestess Lyssa',
    x: 616,
    y: 122,
    radius: 68,
    accent: 0xf97316,
  },
  {
    id: 'stairs',
    label: 'CATACOMBS STAIRS',
    sublabel: '[E] Choose Floor & Descend',
    x: 384,
    y: 432,
    radius: 64,
    accent: 0xef4444,
  },
];

const BRAZIER_POSITIONS: Array<[number, number]> = [
  [216, 148],
  [552, 148],
  [216, 364],
  [552, 364],
  [318, 424],
  [450, 424],
];

interface PeerVisual {
  container: Container;
  halo: Graphics;
  sprite: Sprite;
  nameTag: Text;
  speechBg: Graphics;
  speechText: Text;
}

/**
 * Live Walkable 2.5D Oblique Ashgate Temple Sanctuary Renderer (PixiJS v8).
 * Players walk around the torchlit marble-and-carpet hall with WASD, see ambient
 * adventurers & Merchant Aldric chatting in yellow Tibia overhead speech bubbles,
 * and interact with Vault Chests, Merchant, Vocation Altar, and Catacombs Stairs!
 */
export class SanctuaryRenderer {
  private app: Application;
  private sprites!: SpriteBundle;
  private templeFloorTex: Texture | null = null;
  private templeCarpetTex: Texture | null = null;
  private depotChestTex: Texture | null = null;
  private stairsDownTex: Texture | null = null;

  private worldRoot = new Container();
  private floorLayer = new Container();
  private ySortedLayer = new Container();
  private overlayGraphics = new Graphics();
  private labelLayer = new Container();

  private lightCanvas: HTMLCanvasElement;
  private lightCtx: CanvasRenderingContext2D;
  private lightSprite: Sprite;

  private playerContainer = new Container();
  private playerHalo = new Graphics();
  private playerSprite!: Sprite;
  private playerNameTag!: Text;
  private playerSpeechBg = new Graphics();
  private playerSpeechText!: Text;
  private transformSigil: { sprite: Sprite; age: number } | null = null;
  playerName = 'Adventurer';
  playerTitle = '';
  playerPromoted = false;

  private peerVisuals = new Map<string, PeerVisual>();
  private stationPrompts = new Map<SanctuaryStationId, Text>();

  // Player live Sanctuary coordinates (subtle spawn jitter so multiplayer heroes stand side-by-side!)
  playerX = Math.round(384 + (Math.random() - 0.5) * 110);
  playerY = Math.round(278 + (Math.random() - 0.5) * 36);
  playerFacing: Direction4 = 'down';
  playerVocation: VocationId = 'knight';
  private playerAnimTimer = 0;
  private playerSpeechRemaining = 0;
  private elapsed = 0;
  private zoom = 1.62;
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

    this.worldRoot.addChild(this.floorLayer);
    this.worldRoot.addChild(this.ySortedLayer);
    this.worldRoot.addChild(this.overlayGraphics);
    this.worldRoot.addChild(this.labelLayer);
    this.app.stage.addChild(this.worldRoot);
    this.app.stage.addChild(this.lightSprite);
  }

  static async create(hostEl: HTMLElement, initialVoc: VocationId): Promise<SanctuaryRenderer> {
    const app = new Application();
    await app.init({
      resizeTo: hostEl,
      background: '#09070d',
      antialias: false,
      roundPixels: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    app.canvas.style.display = 'block';
    app.canvas.style.imageRendering = 'pixelated';
    app.canvas.style.cursor = 'pointer';
    hostEl.appendChild(app.canvas);

    const r = new SanctuaryRenderer(app);
    r.playerVocation = initialVoc;
    r.sprites = await loadSpriteBundle();
    r.templeFloorTex = await r.tryLoad('/assets/tiles/temple_floor.png');
    r.templeCarpetTex = await r.tryLoad('/assets/tiles/temple_carpet.png');
    r.depotChestTex = await r.tryLoad('/assets/tiles/depot_chest.png');
    r.stairsDownTex = await r.tryLoad('/assets/tiles/stairs_down.png');
    r.buildHall();
    return r;
  }

  private async tryLoad(url: string): Promise<Texture | null> {
    try {
      const tex = await Assets.load<Texture>(url);
      tex.source.scaleMode = 'nearest';
      return tex;
    } catch {
      return null;
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.app.canvas;
  }

  private getVocTex(v: VocationId): Texture {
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
      const sc = 52 / Math.max(1, this.playerSprite.texture.height);
      this.playerSprite.scale.set(this.playerFacing === 'left' ? -sc : sc, sc);
    }
    // Play golden Ragnarok-style transformation cast circle!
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

  setPlayerIdentity(name: string, title: string, isPromoted: boolean): void {
    this.playerName = name || 'Adventurer';
    this.playerTitle = title;
    this.playerPromoted = isPromoted;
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
    const camX = (MAP_W * TILE_SIZE) / 2;
    const camY = (MAP_H * TILE_SIZE) / 2;
    return {
      x: camX + (sx - cx) / this.zoom,
      y: camY + (sy - cy) / this.zoom,
    };
  }

  pickStationAtScreen(sx: number, sy: number): SanctuaryStationId | null {
    const w = this.screenToWorld(sx, sy);
    for (const st of SANCTUARY_STATIONS) {
      if (Math.hypot(w.x - st.x, w.y - st.y) <= st.radius + 12) {
        return st.id;
      }
    }
    return null;
  }

  getNearestStation(): SanctuaryStationZone | null {
    let best: SanctuaryStationZone | null = null;
    let bestDist = Infinity;
    for (const st of SANCTUARY_STATIONS) {
      const d = Math.hypot(this.playerX - st.x, this.playerY - st.y);
      if (d <= st.radius + 14 && d < bestDist) {
        bestDist = d;
        best = st;
      }
    }
    return best;
  }

  private buildHall(): void {
    const floorTex = this.templeFloorTex ?? this.sprites.tileFloor;
    const carpetTex = this.templeCarpetTex ?? this.sprites.tileFloor;
    const wallTex = this.sprites.tileWall;

    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const isBorder = tx === 0 || ty === 0 || tx === MAP_W - 1 || ty === MAP_H - 1;
        const isCarpet =
          !isBorder &&
          ((tx >= 11 && tx <= 12 && ty >= 3 && ty <= 13) ||
            (ty >= 7 && ty <= 8 && tx >= 4 && tx <= 19));

        const s = new Sprite(isCarpet ? carpetTex : floorTex);
        s.x = tx * TILE_SIZE;
        s.y = ty * TILE_SIZE;
        s.width = TILE_SIZE;
        s.height = TILE_SIZE;
        this.floorLayer.addChild(s);

        // Border walls + 4 decorative temple columns
        const isPillar =
          (tx === 6 && ty === 4) ||
          (tx === 17 && ty === 4) ||
          (tx === 6 && ty === 11) ||
          (tx === 17 && ty === 11);

        if (isBorder || isPillar) {
          const w = new Sprite(wallTex);
          w.x = tx * TILE_SIZE;
          w.y = ty * TILE_SIZE - 16;
          w.width = TILE_SIZE;
          w.height = TILE_SIZE + 16;
          w.zIndex = (ty + 1) * TILE_SIZE;
          this.ySortedLayer.addChild(w);
        }
      }
    }

    // 1. West Alcove: Row of 3 Iron Depot Vault Chests
    for (let i = 0; i < 3; i++) {
      const cy = 204 + i * 52;
      if (this.depotChestTex) {
        const chest = new Sprite(this.depotChestTex);
        chest.anchor.set(0.5, 0.72);
        chest.x = 92;
        chest.y = cy;
        chest.width = 48;
        chest.height = 48;
        chest.zIndex = cy;
        this.ySortedLayer.addChild(chest);
      }
    }

    // 2. East Alcove: Merchant Aldric's Detailed Wood-Plank & Iron-Bracket Supply Counter
    const counter = new Graphics();
    counter.ellipse(592, 302, 13, 5);
    counter.fill({ color: 0x07050a, alpha: 0.5 });
    counter.rect(582, 212, 20, 90);
    counter.fill({ color: 0x4a2c17 });
    counter.stroke({ color: 0x120d16, width: 2 });
    counter.rect(585, 215, 14, 84);
    counter.fill({ color: 0x724529 });
    for (let py = 224; py < 296; py += 14) {
      counter.moveTo(585, py);
      counter.lineTo(599, py);
      counter.stroke({ color: 0x3b2212, width: 1 });
    }
    // Forged brass corner studs
    counter.rect(583, 213, 4, 4);
    counter.rect(597, 213, 4, 4);
    counter.rect(583, 297, 4, 4);
    counter.rect(597, 297, 4, 4);
    counter.fill({ color: 0xc89b3c });
    counter.zIndex = 248;
    this.ySortedLayer.addChild(counter);

    if (this.sprites.dropHpPotion && this.sprites.dropMpPotion && this.sprites.dropRuneDeath) {
      const wares = [this.sprites.dropHpPotion, this.sprites.dropMpPotion, this.sprites.dropRuneDeath];
      wares.forEach((tex, idx) => {
        const item = new Sprite(tex);
        item.anchor.set(0.5);
        item.x = 592;
        item.y = 228 + idx * 24;
        item.width = 18;
        item.height = 18;
        item.zIndex = 250;
        this.ySortedLayer.addChild(item);
      });
    }

    // 3. North Dais: Vocation Altar (4 illuminated class statues!)
    const vocs: VocationId[] = ['knight', 'sorcerer', 'paladin', 'druid'];
    vocs.forEach((vid, i) => {
      const px = 294 + i * 60;
      const py = 104;
      const ped = new Graphics();
      ped.ellipse(px, py + 8, 22, 9);
      ped.fill({ color: 0x1b1624, alpha: 0.92 });
      ped.stroke({ color: 0xc89b3c, width: 1.5 });
      ped.zIndex = py - 4;
      this.ySortedLayer.addChild(ped);

      const st = new Sprite(this.getVocTex(vid));
      st.anchor.set(0.5, 0.72);
      const sc = 46 / Math.max(1, st.texture.height);
      st.scale.set(sc);
      st.x = px;
      st.y = py + 4;
      st.alpha = 0.92;
      st.zIndex = py;
      this.ySortedLayer.addChild(st);
    });

    // 3b. North-East Alcove: Carved Marble & Gold Temple Blessing Shrine
    if (this.sprites.tileBlessingShrine) {
      const shrine = new Sprite(this.sprites.tileBlessingShrine);
      shrine.anchor.set(0.5, 0.72);
      shrine.x = 668;
      shrine.y = 122;
      shrine.width = 58;
      shrine.height = 58;
      shrine.zIndex = 122;
      this.ySortedLayer.addChild(shrine);
    }

    // 4. South Gate: Glowing Catacombs Descent Stairs
    if (this.stairsDownTex) {
      const stairs = new Sprite(this.stairsDownTex);
      stairs.anchor.set(0.5, 0.5);
      stairs.x = 384;
      stairs.y = 434;
      stairs.width = 74;
      stairs.height = 74;
      this.floorLayer.addChild(stairs);
    }

    // Station Floating Banners
    for (const st of SANCTUARY_STATIONS) {
      const lbl = new Text({
        text: st.label,
        style: new TextStyle({
          fontFamily: 'Silkscreen, monospace',
          fontSize: 9,
          fill: '#fef08a',
          stroke: { color: '#09070c', width: 3 },
        }),
      });
      lbl.anchor.set(0.5);
      lbl.x = st.id === 'vault' ? 102 : st.x;
      lbl.y =
        st.id === 'vocation'
          ? 62
          : st.id === 'blessings'
            ? 156
            : st.id === 'stairs'
              ? 476
              : st.id === 'vault'
                ? 162
                : 318;
      this.labelLayer.addChild(lbl);
      this.stationPrompts.set(st.id, lbl);
    }

    // Player Hero Container + Nameplate + Overhead Yellow Tibia Speech Bubble
    this.playerSprite = new Sprite(this.getVocTex(this.playerVocation));
    this.playerSprite.anchor.set(0.5, 0.72);
    const psc = 52 / Math.max(1, this.playerSprite.texture.height);
    this.playerSprite.scale.set(psc);

    this.playerNameTag = new Text({
      text: this.playerTitle ? `${this.playerName}\n<${this.playerTitle}>` : this.playerName,
      style: new TextStyle({
        fontFamily: 'Silkscreen, monospace',
        fontSize: 8,
        fill: '#4ade80',
        stroke: { color: '#09070c', width: 3 },
        align: 'center',
      }),
    });
    this.playerNameTag.anchor.set(0.5);
    this.playerNameTag.y = -46;

    this.playerSpeechText = new Text({
      text: '',
      style: new TextStyle({
        fontFamily: 'Silkscreen, monospace',
        fontSize: 8,
        fill: '#fef08a',
        stroke: { color: '#09070c', width: 3 },
        wordWrap: true,
        wordWrapWidth: 165,
        align: 'center',
      }),
    });
    this.playerSpeechText.anchor.set(0.5, 1);
    this.playerSpeechText.y = -56;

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

    // 1. Player WASD Sanctuary Movement (clamped cleanly inside Sanctuary Hall!)
    const len = Math.hypot(moveX, moveY);
    if (len > 0.01) {
      const speed = 138;
      const nx = moveX / len;
      const ny = moveY / len;
      this.playerX = Math.max(114, Math.min(MAP_W * TILE_SIZE - 166, this.playerX + nx * speed * dt));
      this.playerY = Math.max(114, Math.min(MAP_H * TILE_SIZE - 56, this.playerY + ny * speed * dt));
      this.playerFacing = Math.abs(nx) >= Math.abs(ny) ? (nx > 0 ? 'right' : 'left') : ny > 0 ? 'down' : 'up';
      this.playerAnimTimer += dt;
    }

    const bob = len > 0.01 ? Math.abs(Math.sin(this.playerAnimTimer * 10)) * 3 : 0;
    const sc = 52 / Math.max(1, this.playerSprite.texture.height);
    this.playerContainer.x = Math.round(this.playerX);
    this.playerContainer.y = Math.round(this.playerY);
    this.playerContainer.zIndex = this.playerY;
    this.playerSprite.y = -bob;
    this.playerSprite.scale.set(this.playerFacing === 'left' ? -sc : sc, sc);

    this.playerHalo.clear();
    if (this.playerPromoted) {
      const gp = 0.55 + Math.sin(this.elapsed * 4.5) * 0.2;
      this.playerHalo.ellipse(0, 8, 20, 8.5);
      this.playerHalo.stroke({ color: 0xf0c75e, width: 1.8, alpha: gp });
    }

    // Sync local player live state over WebSocket multiplayer transport!
    transport.syncLocalPlayer({
      name: this.playerName,
      title: this.playerTitle,
      vocationId: this.playerVocation,
      isPromoted: this.playerPromoted,
      x: this.playerX,
      y: this.playerY,
      facing: this.playerFacing,
      isMoving: len > 0.01,
    });

    if (this.playerSpeechRemaining > 0) {
      this.playerSpeechRemaining = Math.max(0, this.playerSpeechRemaining - dt);
      this.playerSpeechText.visible = true;
      this.playerSpeechBg.clear();
      const b = this.playerSpeechText.getLocalBounds();
      this.playerSpeechBg.roundRect(-b.width / 2 - 5, -56 - b.height - 4, b.width + 10, b.height + 7, 2);
      this.playerSpeechBg.fill({ color: 0x0c0a0e, alpha: 0.72 });
      this.playerSpeechBg.stroke({ color: 0xc89b3c, width: 1, alpha: 0.85 });
    } else {
      this.playerSpeechText.visible = false;
      this.playerSpeechBg.clear();
    }

    if (this.transformSigil) {
      this.transformSigil.age += dt;
      this.transformSigil.sprite.x = this.playerX;
      this.transformSigil.sprite.y = this.playerY + 4;
      this.transformSigil.sprite.rotation += dt * 4.2;
      const prog = this.transformSigil.age / 0.65;
      const ssc = (72 / Math.max(1, this.transformSigil.sprite.texture.width)) * (0.7 + prog * 0.5);
      this.transformSigil.sprite.scale.set(ssc);
      this.transformSigil.sprite.alpha = Math.max(0, 1 - prog);
      if (prog >= 1) {
        this.ySortedLayer.removeChild(this.transformSigil.sprite);
        this.transformSigil.sprite.destroy();
        this.transformSigil = null;
      }
    }

    // 2. Tick & Render Ambient Adventurers + Merchant Aldric
    transport.tick(dt);
    const peers = transport.getPeers();
    const seenIds = new Set<string>();
    for (const peer of peers) {
      seenIds.add(peer.id);
      let vis = this.peerVisuals.get(peer.id);
      if (!vis) {
        const container = new Container();
        const halo = new Graphics();
        const peerTex =
          peer.id === 'npc_lyssa' ? this.sprites.priestess_lyssa : this.getVocTex(peer.vocationId);
        const sprite = new Sprite(peerTex);
        sprite.anchor.set(0.5, 0.72);
        const nameTag = new Text({
          text: peer.title ? `${peer.name}\n<${peer.title}>` : peer.name,
          style: new TextStyle({
            fontFamily: 'Silkscreen, monospace',
            fontSize: 8,
            fill: peer.isNpc ? '#f0c75e' : peer.isRemotePlayer ? '#86efac' : '#93c5fd',
            stroke: { color: '#09070c', width: 3 },
            align: 'center',
          }),
        });
        nameTag.anchor.set(0.5);
        nameTag.y = -46;
        const speechBg = new Graphics();
        const speechText = new Text({
          text: '',
          style: new TextStyle({
            fontFamily: 'Silkscreen, monospace',
            fontSize: 7.5,
            fill: '#fef08a',
            stroke: { color: '#09070c', width: 3 },
            wordWrap: true,
            wordWrapWidth: 165,
            align: 'center',
          }),
        });
        speechText.anchor.set(0.5, 1);
        speechText.y = -58;
        container.addChild(halo, sprite, nameTag, speechBg, speechText);
        this.ySortedLayer.addChild(container);
        vis = { container, halo, sprite, nameTag, speechBg, speechText };
        this.peerVisuals.set(peer.id, vis);
      }

      // Live update remote peer texture, name/title, and Promotion halo!
      if (!peer.isNpc) {
        const wantedTex = this.getVocTex(peer.vocationId);
        if (vis.sprite.texture !== wantedTex) vis.sprite.texture = wantedTex;
        const wantedLabel = peer.title ? `${peer.name}\n<${peer.title}>` : peer.name;
        if (vis.nameTag.text !== wantedLabel) vis.nameTag.text = wantedLabel;
        vis.halo.clear();
        if (peer.isPromoted) {
          const gp = 0.55 + Math.sin(this.elapsed * 4.5) * 0.2;
          vis.halo.ellipse(0, 8, 20, 8.5);
          vis.halo.stroke({ color: 0xf0c75e, width: 1.8, alpha: gp });
        }
      }

      const psc = 50 / Math.max(1, vis.sprite.texture.height);
      const pbob = peer.isMoving ? Math.abs(Math.sin(peer.animTimer * 9)) * 2.5 : 0;
      vis.container.x = Math.round(peer.x);
      vis.container.y = Math.round(peer.y);
      vis.container.zIndex = peer.y;
      vis.sprite.y = -pbob;
      vis.sprite.scale.set(peer.facing === 'left' ? -psc : psc, psc);

      if (peer.speechText && peer.speechRemaining > 0) {
        // Flip north-edge NPCs (like Priestess Lyssa) downward so bubbles NEVER clip under the header!
        // Offset cleanly above 2-line <Title> nameplates (-68px) with exact speechBg alignment!
        const flipBelow = peer.y < 145;
        const hasTitle = Boolean(peer.title);
        const bubbleY = flipBelow ? 22 : hasTitle ? -68 : -58;
        vis.speechText.anchor.set(0.5, flipBelow ? 0 : 1);
        vis.speechText.y = bubbleY;
        vis.speechText.text = peer.speechText;
        vis.speechText.visible = true;
        vis.speechBg.clear();
        const b = vis.speechText.getLocalBounds();
        const bgTop = flipBelow ? bubbleY - 3 : bubbleY - b.height - 4;
        vis.speechBg.roundRect(-b.width / 2 - 5, bgTop, b.width + 10, b.height + 7, 2);
        vis.speechBg.fill({ color: 0x0c0a0e, alpha: 0.8 });
        vis.speechBg.stroke({ color: peer.isNpc ? 0x4ade80 : 0xc89b3c, width: 1, alpha: 0.9 });
      } else {
        vis.speechText.visible = false;
        vis.speechBg.clear();
      }
    }

    // Remove disconnected remote players cleanly!
    for (const [id, vis] of this.peerVisuals) {
      if (!seenIds.has(id)) {
        this.ySortedLayer.removeChild(vis.container);
        vis.container.destroy({ children: true });
        this.peerVisuals.delete(id);
      }
    }

    // 3. Draw Brazier Flames + Active Station Proximity Rings
    const g = this.overlayGraphics;
    g.clear();
    const nearest = this.getNearestStation();

    for (const st of SANCTUARY_STATIONS) {
      const active = nearest?.id === st.id;
      const pulse = 0.65 + Math.sin(this.elapsed * 5) * 0.25;
      g.ellipse(st.x, st.y + 8, active ? 32 : 24, active ? 13 : 10);
      g.stroke({ color: st.accent, width: active ? 2.5 : 1.2, alpha: active ? 0.95 : 0.35 * pulse });
      const prompt = this.stationPrompts.get(st.id);
      if (prompt) {
        prompt.text = active ? `${st.label}\n${st.sublabel}` : st.label;
      }
    }

    for (let i = 0; i < BRAZIER_POSITIONS.length; i++) {
      const [bx, by] = BRAZIER_POSITIONS[i]!;
      const flick = 1 + Math.sin(this.elapsed * 9 + i * 1.4) * 0.08;
      g.ellipse(bx, by + 5, 9, 4.5);
      g.fill({ color: 0x09070c, alpha: 0.55 });
      g.rect(bx - 5, by - 2, 10, 6);
      g.fill({ color: 0x3b3544 });
      g.stroke({ color: 0x151118, width: 1.2 });
      g.rect(bx - 7, by - 6, 14, 5);
      g.fill({ color: 0x26212e });
      g.stroke({ color: 0x564e63, width: 1 });
      g.circle(bx, by - 9, 4.5 * flick);
      g.fill({ color: 0xf59e3d, alpha: 0.92 });
      g.circle(bx + Math.sin(this.elapsed * 13 + i) * 1.1, by - 11, 2.3 * flick);
      g.fill({ color: 0xfef08a, alpha: 0.98 });
    }

    // 4. Fit Sanctuary Hall cleanly inside ANY viewport width/height (1280x720, 1440x900, 1920x1080)
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    const mapPxW = MAP_W * TILE_SIZE;
    const mapPxH = MAP_H * TILE_SIZE;
    this.zoom = Math.max(1.25, Math.min(2.1, Math.min((sw * 0.96) / mapPxW, (sh * 0.88) / mapPxH)));
    this.worldRoot.scale.set(this.zoom);
    this.worldRoot.x = Math.round(sw * 0.5 - (mapPxW * 0.5) * this.zoom);
    this.worldRoot.y = Math.round(sh * 0.5 - (mapPxH * 0.5) * this.zoom);

    // 5. Warm Candlelit Sanctuary Ambient Lighting (rebuilt cleanly on resize -> ZERO black frame bug!)
    const lightScale = 0.25;
    const lw = Math.max(160, Math.ceil(sw * lightScale) + 2);
    const lh = Math.max(90, Math.ceil(sh * lightScale) + 2);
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
    ctx.fillStyle = 'rgba(11, 8, 16, 0.44)';
    ctx.fillRect(0, 0, lw, lh);
    ctx.globalCompositeOperation = 'destination-out';

    const w2l = (wx: number, wy: number) => ({
      x: (this.worldRoot.x + wx * this.zoom) * lightScale,
      y: (this.worldRoot.y + wy * this.zoom) * lightScale,
    });

    // Warm sanctuary center glow + player + braziers
    const lights: Array<[number, number, number]> = [
      [384, 240, 290],
      [this.playerX, this.playerY, 175],
      [384, 434, 150],
      ...BRAZIER_POSITIONS.map(([x, y]): [number, number, number] => [x, y, 165]),
    ];

    for (const [lx, ly, radWorld] of lights) {
      const p = w2l(lx, ly);
      const r = radWorld * this.zoom * lightScale;
      const grad = ctx.createRadialGradient(p.x, p.y, r * 0.1, p.x, p.y, r);
      grad.addColorStop(0, 'rgba(0,0,0,0.95)');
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
    this.app.destroy(true, { children: true, texture: false });
  }
}

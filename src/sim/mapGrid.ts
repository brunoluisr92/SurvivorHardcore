import type { FloorDef, Vec2 } from '../data/types';

export const TILE_FLOOR = 0;
export const TILE_WALL = 1;
export const TILE_MOSS = 2;
export const TILE_GRATE = 3;
export const TILE_DIRT = 4;

export interface TorchLight {
  x: number;
  y: number;
  radius: number;
  flickerPhase: number;
}

export interface TempWall {
  id: number;
  tx: number;
  ty: number;
  x: number;
  y: number;
  remaining: number;
  kind: 'magic_wall' | 'wild_growth';
}

export class DungeonMap {
  readonly widthTiles: number;
  readonly heightTiles: number;
  readonly tileSize: number;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly tiles: Uint8Array;
  readonly tempWallGrid: Uint8Array;
  readonly torches: TorchLight[] = [];
  readonly spawnAnchors: Vec2[] = [];
  readonly tempWalls: TempWall[] = [];
  private nextWallId = 1;

  constructor(floor: FloorDef) {
    this.widthTiles = floor.widthTiles;
    this.heightTiles = floor.heightTiles;
    this.tileSize = floor.tileSize;
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;
    this.tiles = new Uint8Array(this.widthTiles * this.heightTiles);
    this.tempWallGrid = new Uint8Array(this.widthTiles * this.heightTiles);
    this.generateCatacombsLayout();
  }

  private idx(tx: number, ty: number): number {
    return ty * this.widthTiles + tx;
  }

  private generateCatacombsLayout(): void {
    const w = this.widthTiles;
    const h = this.heightTiles;

    // 1. Fill floor with subtle deterministic stone/moss/dirt variation
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hash = ((x * 73856093) ^ (y * 19349663)) >>> 0;
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          this.tiles[this.idx(x, y)] = TILE_WALL;
        } else if (hash % 17 === 0) {
          this.tiles[this.idx(x, y)] = TILE_MOSS;
        } else if (hash % 29 === 0) {
          this.tiles[this.idx(x, y)] = TILE_DIRT;
        } else if (hash % 47 === 0) {
          this.tiles[this.idx(x, y)] = TILE_GRATE;
        } else {
          this.tiles[this.idx(x, y)] = TILE_FLOOR;
        }
      }
    }

    // 2. Classic Tibia catacomb pillars (2x2 stone columns creating kiting lanes & choke points)
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);

    const placeBlock = (bx: number, by: number, bw: number, bh: number) => {
      for (let dy = 0; dy < bh; dy++) {
        for (let dx = 0; dx < bw; dx++) {
          const tx = bx + dx;
          const ty = by + dy;
          if (tx > 1 && ty > 1 && tx < w - 2 && ty < h - 2) {
            this.tiles[this.idx(tx, ty)] = TILE_WALL;
          }
        }
      }
    };

    // Inner sanctuary ring — 4 sturdy 2x2 pillars framing the center
    placeBlock(cx - 7, cy - 6, 2, 2);
    placeBlock(cx + 5, cy - 6, 2, 2);
    placeBlock(cx - 7, cy + 4, 2, 2);
    placeBlock(cx + 5, cy + 4, 2, 2);

    // Outer choke-point L-walls (tactical Magic Wall & Dragon-dodge cover)
    placeBlock(7, 6, 4, 2);
    placeBlock(7, 8, 2, 3);

    placeBlock(w - 11, 6, 4, 2);
    placeBlock(w - 9, 8, 2, 3);

    placeBlock(7, h - 8, 4, 2);
    placeBlock(7, h - 11, 2, 3);

    placeBlock(w - 11, h - 8, 4, 2);
    placeBlock(w - 9, h - 11, 2, 3);

    // Mid-wing stone buttresses
    placeBlock(cx - 1, 5, 2, 2);
    placeBlock(cx - 1, h - 7, 2, 2);
    placeBlock(5, cy - 1, 2, 2);
    placeBlock(w - 7, cy - 1, 2, 2);

    // 3. Place warm flickering dungeon torches near pillars and walls
    const torchCoords: Array<[number, number]> = [
      [cx - 6, cy - 4],
      [cx + 6, cy - 4],
      [cx - 6, cy + 6],
      [cx + 6, cy + 6],
      [10, 8],
      [w - 10, 8],
      [10, h - 8],
      [w - 10, h - 8],
      [cx, 7],
      [cx, h - 7],
      [7, cy],
      [w - 7, cy],
    ];

    torchCoords.forEach(([tx, ty], i) => {
      this.torches.push({
        x: (tx + 0.5) * this.tileSize,
        y: (ty + 0.5) * this.tileSize,
        radius: 170,
        flickerPhase: i * 1.37,
      });
    });

    // 4. Perimeter monster spawn anchors (away from player start)
    const anchors: Array<[number, number]> = [
      [3, 3],
      [cx, 3],
      [w - 4, 3],
      [3, cy],
      [w - 4, cy],
      [3, h - 4],
      [cx, h - 4],
      [w - 4, h - 4],
      [13, 3],
      [w - 14, 3],
      [13, h - 4],
      [w - 14, h - 4],
    ];
    for (const [tx, ty] of anchors) {
      if (!this.isTileBlocked(tx, ty)) {
        this.spawnAnchors.push({
          x: (tx + 0.5) * this.tileSize,
          y: (ty + 0.5) * this.tileSize,
        });
      }
    }
  }

  getCenterPx(): Vec2 {
    return {
      x: (this.widthTiles * this.tileSize) / 2,
      y: (this.heightTiles * this.tileSize) / 2,
    };
  }

  worldToTile(x: number, y: number): { tx: number; ty: number } {
    return {
      tx: Math.floor(x / this.tileSize),
      ty: Math.floor(y / this.tileSize),
    };
  }

  isTileBlocked(tx: number, ty: number): boolean {
    if (tx < 0 || ty < 0 || tx >= this.widthTiles || ty >= this.heightTiles) {
      return true;
    }
    const i = this.idx(tx, ty);
    return this.tiles[i] === TILE_WALL || this.tempWallGrid[i] === 1;
  }

  placeTempWall(
    worldX: number,
    worldY: number,
    duration: number,
    kind: 'magic_wall' | 'wild_growth' = 'magic_wall',
  ): TempWall | null {
    const { tx, ty } = this.worldToTile(worldX, worldY);
    if (this.isTileBlocked(tx, ty)) return null;
    const i = this.idx(tx, ty);
    this.tempWallGrid[i] = 1;
    const wall: TempWall = {
      id: this.nextWallId++,
      tx,
      ty,
      x: (tx + 0.5) * this.tileSize,
      y: (ty + 0.5) * this.tileSize,
      remaining: duration,
      kind,
    };
    this.tempWalls.push(wall);
    return wall;
  }

  tickTempWalls(dt: number): void {
    for (let i = this.tempWalls.length - 1; i >= 0; i--) {
      const w = this.tempWalls[i]!;
      w.remaining -= dt;
      if (w.remaining <= 0) {
        this.tempWallGrid[this.idx(w.tx, w.ty)] = 0;
        this.tempWalls.splice(i, 1);
      }
    }
  }

  /** Resolves circle collision against blocked tiles cleanly */
  resolveCircleCollision(pos: Vec2, radius: number): void {
    const minTx = Math.floor((pos.x - radius) / this.tileSize);
    const maxTx = Math.floor((pos.x + radius) / this.tileSize);
    const minTy = Math.floor((pos.y - radius) / this.tileSize);
    const maxTy = Math.floor((pos.y + radius) / this.tileSize);

    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (!this.isTileBlocked(tx, ty)) continue;

        const rectLeft = tx * this.tileSize;
        const rectRight = rectLeft + this.tileSize;
        const rectTop = ty * this.tileSize;
        const rectBottom = rectTop + this.tileSize;

        const closestX = Math.max(rectLeft, Math.min(pos.x, rectRight));
        const closestY = Math.max(rectTop, Math.min(pos.y, rectBottom));
        const dx = pos.x - closestX;
        const dy = pos.y - closestY;
        const distSq = dx * dx + dy * dy;

        if (distSq < radius * radius) {
          if (distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const overlap = radius - dist;
            pos.x += (dx / dist) * overlap;
            pos.y += (dy / dist) * overlap;
          } else {
            // Center fell inside tile — push toward nearest edge
            const penLeft = Math.abs(pos.x - rectLeft);
            const penRight = Math.abs(rectRight - pos.x);
            const penTop = Math.abs(pos.y - rectTop);
            const penBottom = Math.abs(rectBottom - pos.y);
            const minPen = Math.min(penLeft, penRight, penTop, penBottom);
            if (minPen === penLeft) pos.x = rectLeft - radius;
            else if (minPen === penRight) pos.x = rectRight + radius;
            else if (minPen === penTop) pos.y = rectTop - radius;
            else pos.y = rectBottom + radius;
          }
        }
      }
    }

    // Clamp inside outer border walls
    const pad = this.tileSize + radius;
    pos.x = Math.max(pad, Math.min(this.widthPx - pad, pos.x));
    pos.y = Math.max(pad, Math.min(this.heightPx - pad, pos.y));
  }

  hasLineOfSight(x1: number, y1: number, x2: number, y2: number): boolean {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 12));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const { tx, ty } = this.worldToTile(x1 + dx * t, y1 + dy * t);
      if (this.isTileBlocked(tx, ty)) return false;
    }
    return true;
  }
}

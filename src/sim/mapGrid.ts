import type { BiomeId, FloorDef, Vec2 } from '../data/types';
import { SeededRng } from './rng';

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
  readonly biome: BiomeId;
  readonly seed: number;
  readonly tiles: Uint8Array;
  readonly tempWallGrid: Uint8Array;
  readonly torches: TorchLight[] = [];
  readonly spawnAnchors: Vec2[] = [];
  readonly tempWalls: TempWall[] = [];
  private nextWallId = 1;

  constructor(floor: FloorDef, seed?: number) {
    this.widthTiles = floor.widthTiles;
    this.heightTiles = floor.heightTiles;
    this.tileSize = floor.tileSize;
    this.widthPx = this.widthTiles * this.tileSize;
    this.heightPx = this.heightTiles * this.tileSize;
    this.biome = floor.biome;
    this.seed = (seed ?? floor.floorNumber * 2654435761) >>> 0;
    this.tiles = new Uint8Array(this.widthTiles * this.heightTiles);
    this.tempWallGrid = new Uint8Array(this.widthTiles * this.heightTiles);
    if (floor.id === 'pinnacle_demon_crucible') {
      this.generateDemonCrucibleLayout();
    } else {
      this.generateBiomeLayout(floor.biome, this.seed);
    }
  }

  /**
   * Handcrafted 6×6-tile no-kite iron chamber (The Demon Crucible — Classic Tibia Tribute).
   * Thick solid perimeter walls leave an exact 6×6 inner killbox with zero kite corridors!
   */
  private generateDemonCrucibleLayout(): void {
    const w = this.widthTiles;
    const h = this.heightTiles;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    // Fill entire map with solid obsidian walls, then carve an exact 6×6 open inner chamber!
    this.tiles.fill(TILE_WALL);
    for (let dy = -3; dy < 3; dy++) {
      for (let dx = -3; dx < 3; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        this.tiles[this.idx(tx, ty)] = (dx + dy) % 2 === 0 ? TILE_FLOOR : TILE_GRATE;
      }
    }
    const ts = this.tileSize;
    const corners: Array<[number, number]> = [
      [cx - 3, cy - 3],
      [cx + 2, cy - 3],
      [cx - 3, cy + 2],
      [cx + 2, cy + 2],
    ];
    for (const [tx, ty] of corners) {
      this.torches.push({
        x: (tx + 0.5) * ts,
        y: (ty + 0.5) * ts,
        radius: 170,
        flickerPhase: tx * 0.7 + ty * 1.1,
      });
      this.spawnAnchors.push({ x: (tx + 0.5) * ts, y: (ty + 0.5) * ts });
    }
  }

  private idx(tx: number, ty: number): number {
    return ty * this.widthTiles + tx;
  }

  private placeBlock(bx: number, by: number, bw: number, bh: number): void {
    const w = this.widthTiles;
    const h = this.heightTiles;
    for (let dy = 0; dy < bh; dy++) {
      for (let dx = 0; dx < bw; dx++) {
        const tx = bx + dx;
        const ty = by + dy;
        if (tx > 1 && ty > 1 && tx < w - 2 && ty < h - 2) {
          this.tiles[this.idx(tx, ty)] = TILE_WALL;
        }
      }
    }
  }

  private clearRect(bx: number, by: number, bw: number, bh: number): void {
    const w = this.widthTiles;
    const h = this.heightTiles;
    for (let dy = 0; dy < bh; dy++) {
      for (let dx = 0; dx < bw; dx++) {
        const tx = bx + dx;
        const ty = by + dy;
        if (tx > 0 && ty > 0 && tx < w - 1 && ty < h - 1) {
          if (this.tiles[this.idx(tx, ty)] === TILE_WALL) {
            this.tiles[this.idx(tx, ty)] = TILE_FLOOR;
          }
        }
      }
    }
  }

  private generateBiomeLayout(biome: BiomeId, seed: number): void {
    const w = this.widthTiles;
    const h = this.heightTiles;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h / 2);
    const rng = new SeededRng(seed || 1337);

    // 1. Seeded stone / moss / grate / dirt base flooring
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const hash = (((x * 73856093) ^ (y * 19349663) ^ seed) >>> 0);
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
          this.tiles[this.idx(x, y)] = TILE_WALL;
        } else if (hash % (biome === 'caldera' ? 23 : 17) === 0) {
          this.tiles[this.idx(x, y)] = TILE_MOSS;
        } else if (hash % 29 === 0) {
          this.tiles[this.idx(x, y)] = TILE_DIRT;
        } else if (hash % (biome === 'catacombs' ? 37 : 53) === 0) {
          this.tiles[this.idx(x, y)] = TILE_GRATE;
        } else {
          this.tiles[this.idx(x, y)] = TILE_FLOOR;
        }
      }
    }

    const torchCoords: Array<[number, number]> = [];

    if (biome === 'catacombs') {
      // Floor -1: Classic 2x2 kiting pillars + seed-varied choke L-walls & drainage grates
      const innerX = rng.int(6, 8);
      const innerY = rng.int(5, 7);
      this.placeBlock(cx - innerX, cy - innerY, 2, 2);
      this.placeBlock(cx + innerX - 2, cy - innerY, 2, 2);
      this.placeBlock(cx - innerX, cy + innerY - 2, 2, 2);
      this.placeBlock(cx + innerX - 2, cy + innerY - 2, 2, 2);

      // Seed-varied corner L-walls (toggle horizontal vs vertical legs slightly for fresh kiting routes)
      const flip = rng.chance(0.5);
      const lwX = flip ? 4 : 3;
      const lwY = flip ? 3 : 4;
      this.placeBlock(7, 6, lwX, 2);
      this.placeBlock(7, 8, 2, lwY);

      this.placeBlock(w - 7 - lwX, 6, lwX, 2);
      this.placeBlock(w - 9, 8, 2, lwY);

      this.placeBlock(7, h - 8, lwX, 2);
      this.placeBlock(7, h - 8 - lwY, 2, lwY);

      this.placeBlock(w - 7 - lwX, h - 8, lwX, 2);
      this.placeBlock(w - 9, h - 8 - lwY, 2, lwY);

      // Mid-wing stone buttresses with seeded offset
      const wingShift = rng.int(-1, 1);
      this.placeBlock(cx - 1 + wingShift, 5, 2, 2);
      this.placeBlock(cx - 1 - wingShift, h - 7, 2, 2);
      this.placeBlock(5, cy - 1 + wingShift, 2, 2);
      this.placeBlock(w - 7, cy - 1 - wingShift, 2, 2);

      torchCoords.push(
        [cx - innerX + 1, cy - innerY + 2],
        [cx + innerX - 1, cy - innerY + 2],
        [cx - innerX + 1, cy + innerY],
        [cx + innerX - 1, cy + innerY],
        [10, 8],
        [w - 10, 8],
        [10, h - 8],
        [w - 10, h - 8],
        [cx, 7],
        [cx, h - 7],
        [7, cy],
        [w - 7, cy],
      );
    } else if (biome === 'necropolis') {
      // Floor -2: Crypt Mausoleum with 4 corner sarcophagus chambers (2-tile archways!) & central ossuary ring
      const chW = 8;
      const chH = 6;
      const buildChamber = (ox: number, oy: number, doorRight: boolean, doorBottom: boolean) => {
        // Perimeter walls of sarcophagus chamber
        this.placeBlock(ox, oy, chW, 1);
        this.placeBlock(ox, oy + chH - 1, chW, 1);
        this.placeBlock(ox, oy, 1, chH);
        this.placeBlock(ox + chW - 1, oy, 1, chH);
        // Carve generous 2-tile archways on both inner faces so hero can kite through cleanly!
        const horizDoorY = oy + Math.floor(chH / 2) - 1;
        const vertDoorX = ox + Math.floor(chW / 2) - 1;
        this.clearRect(doorRight ? ox + chW - 1 : ox, horizDoorY, 1, 2);
        this.clearRect(vertDoorX, doorBottom ? oy + chH - 1 : oy, 2, 1);
        // Also open outer flank doorway so chambers are never dead-ends
        this.clearRect(doorRight ? ox : ox + chW - 1, horizDoorY, 1, 2);
        // Central stone sarcophagus plinth inside chamber
        if (rng.chance(0.75)) {
          this.placeBlock(ox + 3, oy + 2, 2, 2);
        }
      };

      buildChamber(5, 4, true, true);
      buildChamber(w - 5 - chW, 4, false, true);
      buildChamber(5, h - 4 - chH, true, false);
      buildChamber(w - 5 - chW, h - 4 - chH, false, false);

      // Central Ossuary octagonal pillar ring (leaves generous center arena)
      const oxOff = rng.int(7, 9);
      const oyOff = rng.int(5, 6);
      this.placeBlock(cx - oxOff, cy - 2, 2, 4);
      this.placeBlock(cx + oxOff - 2, cy - 2, 2, 4);
      this.placeBlock(cx - 2, cy - oyOff - 1, 4, 2);
      this.placeBlock(cx - 2, cy + oyOff - 1, 4, 2);

      torchCoords.push(
        [9, 7],
        [w - 9, 7],
        [9, h - 7],
        [w - 9, h - 7],
        [cx - oxOff + 2, cy],
        [cx + oxOff - 3, cy],
        [cx, cy - oyOff + 1],
        [cx, cy + oyOff - 2],
        [cx - 5, 4],
        [cx + 5, h - 5],
      );
    } else if (biome === 'caldera') {
      // Floor -3: Open Volcanic Amphitheater ringed by basalt buttresses & fast side ridge kiting lanes
      const ringRx = Math.floor(w * 0.31);
      const ringRy = Math.floor(h * 0.31);
      const buttressCount = 10;
      const phaseOffset = rng.range(0, (Math.PI * 2) / buttressCount);
      for (let i = 0; i < buttressCount; i++) {
        const a = (i * Math.PI * 2) / buttressCount + phaseOffset;
        const bx = Math.round(cx + Math.cos(a) * ringRx) - 1;
        const by = Math.round(cy + Math.sin(a) * ringRy) - 1;
        const bw = i % 2 === 0 ? 3 : 2;
        const bh = i % 2 === 0 ? 2 : 3;
        this.placeBlock(bx, by, bw, bh);
        torchCoords.push([
          Math.max(2, Math.min(w - 3, Math.round(cx + Math.cos(a) * (ringRx - 2)))),
          Math.max(2, Math.min(h - 3, Math.round(cy + Math.sin(a) * (ringRy - 2)))),
        ]);
      }

      // Twin inner obsidian cover spikes flanking the open volcanic pit (for diagonal Dragon wave dodging!)
      const pitOff = rng.int(6, 8);
      this.placeBlock(cx - pitOff, cy - 1, 2, 2);
      this.placeBlock(cx + pitOff - 2, cy - 1, 2, 2);

      // Fast outer ridge stone baffles near top/bottom perimeter
      this.placeBlock(cx - 2, 4, 4, 1);
      this.placeBlock(cx - 2, h - 5, 4, 1);

      torchCoords.push([cx - pitOff + 1, cy - 2], [cx + pitOff - 1, cy + 2]);
    } else {
      // Floor -4 (sanctum): Grand Gothic Nave with twin monumental colonnades framing a central blood-aisle & side chapels
      const colTopY = cy - 6;
      const colBotY = cy + 4;
      const colStartX = 8;
      const colEndX = w - 10;
      const stepX = rng.int(5, 6);

      for (let tx = colStartX; tx <= colEndX; tx += stepX) {
        // Leave central transept crossing open!
        if (Math.abs(tx - cx) <= 3) continue;
        this.placeBlock(tx, colTopY, 2, 2);
        this.placeBlock(tx, colBotY, 2, 2);
        torchCoords.push([tx + 1, colTopY + 2], [tx + 1, colBotY - 1]);
      }

      // Side Chapel alcoves along north and south flanks
      const chapelOffset = rng.int(10, 12);
      this.placeBlock(cx - chapelOffset, 3, 2, 4);
      this.placeBlock(cx + chapelOffset - 2, 3, 2, 4);
      this.placeBlock(cx - chapelOffset, h - 7, 2, 4);
      this.placeBlock(cx + chapelOffset - 2, h - 7, 2, 4);

      // West & East Gothic Altar screens with twin flanking doors
      this.placeBlock(5, cy - 3, 2, 6);
      this.placeBlock(w - 7, cy - 3, 2, 6);
      torchCoords.push([7, cy], [w - 8, cy], [cx, 4], [cx, h - 5]);
    }

    // Always guarantee a spacious, walkable center spawn zone (±4 tiles around center)
    this.clearRect(cx - 4, cy - 4, 9, 9);

    // Register deduplicated warm torches
    const seenTorch = new Set<string>();
    torchCoords.forEach(([tx, ty], i) => {
      const clampedX = Math.max(2, Math.min(w - 3, tx));
      const clampedY = Math.max(2, Math.min(h - 3, ty));
      const key = `${clampedX},${clampedY}`;
      if (seenTorch.has(key)) return;
      seenTorch.add(key);
      this.torches.push({
        x: (clampedX + 0.5) * this.tileSize,
        y: (clampedY + 0.5) * this.tileSize,
        radius: biome === 'caldera' ? 190 : 170,
        flickerPhase: i * 1.37,
      });
    });

    // Perimeter monster spawn anchors (always walkable & away from player start)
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
      [3, Math.floor(h * 0.25)],
      [w - 4, Math.floor(h * 0.25)],
      [3, Math.floor(h * 0.75)],
      [w - 4, Math.floor(h * 0.75)],
    ];
    for (const [tx, ty] of anchors) {
      if (!this.isTileBlocked(tx, ty)) {
        this.spawnAnchors.push({
          x: (tx + 0.5) * this.tileSize,
          y: (ty + 0.5) * this.tileSize,
        });
      }
    }
    // Safety fallback so spawnAnchors is never empty
    if (this.spawnAnchors.length === 0) {
      this.spawnAnchors.push({ x: 3.5 * this.tileSize, y: 3.5 * this.tileSize });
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

  /** Clamps a world coordinate cleanly onto the nearest walkable open floor tile */
  snapToOpenPosition(x: number, y: number, radius = 12): Vec2 {
    const pt = {
      x: Math.max(this.tileSize * 1.5, Math.min(this.widthPx - this.tileSize * 1.5, x)),
      y: Math.max(this.tileSize * 1.5, Math.min(this.heightPx - this.tileSize * 1.5, y)),
    };
    const { tx, ty } = this.worldToTile(pt.x, pt.y);
    if (this.isTileBlocked(tx, ty)) {
      outer: for (let r = 1; r <= 6; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
            if (!this.isTileBlocked(tx + dx, ty + dy)) {
              pt.x = (tx + dx + 0.5) * this.tileSize;
              pt.y = (ty + dy + 0.5) * this.tileSize;
              break outer;
            }
          }
        }
      }
    }
    this.resolveCircleCollision(pt, radius);
    return pt;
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

  removeTempWall(wallId: number): TempWall | null {
    const idx = this.tempWalls.findIndex((w) => w.id === wallId);
    if (idx === -1) return null;
    const wall = this.tempWalls[idx]!;
    this.tempWallGrid[this.idx(wall.tx, wall.ty)] = 0;
    this.tempWalls.splice(idx, 1);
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

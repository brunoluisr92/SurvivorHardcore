export interface SpatialItem {
  id: number;
  x: number;
  y: number;
  radius: number;
}

/**
 * Uniform spatial hash grid for O(1)-average proximity, collision,
 * body-blocking, and AoE queries with 400-500+ active monsters.
 */
export class SpatialHash<T extends SpatialItem> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cells = new Map<number, T[]>();

  constructor(cellSize = 64) {
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
  }

  clear(): void {
    this.cells.clear();
  }

  private hash(cx: number, cy: number): number {
    // Supports coordinates well beyond any dungeon map size
    return ((cx + 4096) << 14) ^ (cy + 4096);
  }

  insert(item: T): void {
    const minX = Math.floor((item.x - item.radius) * this.invCellSize);
    const maxX = Math.floor((item.x + item.radius) * this.invCellSize);
    const minY = Math.floor((item.y - item.radius) * this.invCellSize);
    const maxY = Math.floor((item.y + item.radius) * this.invCellSize);

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const key = this.hash(cx, cy);
        let bucket = this.cells.get(key);
        if (!bucket) {
          bucket = [];
          this.cells.set(key, bucket);
        }
        bucket.push(item);
      }
    }
  }

  queryRadius(x: number, y: number, radius: number, out: T[] = []): T[] {
    out.length = 0;
    const minX = Math.floor((x - radius) * this.invCellSize);
    const maxX = Math.floor((x + radius) * this.invCellSize);
    const minY = Math.floor((y - radius) * this.invCellSize);
    const maxY = Math.floor((y + radius) * this.invCellSize);

    const seen = new Set<number>();

    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const bucket = this.cells.get(this.hash(cx, cy));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i]!;
          if (seen.has(item.id)) continue;
          const dx = item.x - x;
          const dy = item.y - y;
          const maxDist = radius + item.radius;
          if (dx * dx + dy * dy <= maxDist * maxDist) {
            seen.add(item.id);
            out.push(item);
          }
        }
      }
    }

    return out;
  }

  getCellSize(): number {
    return this.cellSize;
  }
}

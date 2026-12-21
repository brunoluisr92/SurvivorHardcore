import { describe, expect, it } from 'vitest';
import { SpatialHash, type SpatialItem } from '../src/sim/spatialHash';

describe('SpatialHash', () => {
  it('returns only entities within query radius including entity radius', () => {
    const hash = new SpatialHash<SpatialItem>(64);
    hash.insert({ id: 1, x: 100, y: 100, radius: 12 });
    hash.insert({ id: 2, x: 145, y: 100, radius: 12 });
    hash.insert({ id: 3, x: 300, y: 300, radius: 12 });

    const hits = hash.queryRadius(100, 100, 40);
    const ids = hits.map((h) => h.id).sort((a, b) => a - b);

    expect(ids).toEqual([1, 2]);
  });

  it('deduplicates large entities spanning multiple cells', () => {
    const hash = new SpatialHash<SpatialItem>(32);
    hash.insert({ id: 42, x: 64, y: 64, radius: 40 });

    const hits = hash.queryRadius(64, 64, 50);
    expect(hits).toHaveLength(1);
    expect(hits[0]?.id).toBe(42);
  });
});

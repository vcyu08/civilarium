import { expect, test } from 'vitest';
import { createVillage } from '@civilarium/sim-core';
import { landFaces } from '../land.ts';
import { groundOf } from '../layout.ts';
import { palette } from '../palette.ts';

const { map } = createVillage('aurel');

test('a cell has a wall only toward lower ground or the sea, because a buried wall shows through as dots', () => {
  const faces = landFaces(map, false);
  for (const tile of map.tiles) {
    const walls = faces.filter((f) => f.tile === tile.id && f.color === palette.earth);
    const open = tile.neighbors.filter((id) => {
      const other = id === null ? undefined : map.tiles[id - 1];
      return !other || groundOf(other) < groundOf(tile);
    });
    expect(walls).toHaveLength(open.length);
  }
});

test('the river narrows and the grass pales in the dry season', () => {
  const width = (dry: boolean): number => {
    const xs = landFaces(map, dry).filter((f) => f.color === palette.river && f.normal === null).flatMap((f) => f.points.map((p) => p[0]));
    return Math.max(...xs) - Math.min(...xs);
  };
  expect(width(true)).toBeLessThan(width(false));
  expect(landFaces(map, true).some((f) => f.color === palette.grass || f.color === palette.fertile)).toBe(false);
});

import { expect, test } from 'vitest';
import { cells, hexDistance, neighborsOf, tileIdAt } from '../hex.ts';

test('a radius-5 grid has 91 cells with IDs sorted by r then q', () => {
  expect(cells.length).toBe(91);
  expect(cells.map((c) => c.id)).toEqual(Array.from({ length: 91 }, (_, i) => i + 1));
  expect(cells[0]).toEqual({ id: 1, q: 0, r: -5 });
  expect(cells[90]).toEqual({ id: 91, q: 0, r: 5 });
  expect(tileIdAt(0, 0)).toBe(46);
  expect(tileIdAt(6, 0)).toBeNull();
});

test('neighbor links are mutual, one step apart, and missing only at the coast', () => {
  let coastal = 0;
  for (const cell of cells) {
    const links = neighborsOf(cell);
    expect(links).toHaveLength(6);
    links.forEach((id, side) => {
      if (id === null) return;
      const other = cells[id - 1];
      if (!other) throw new Error('dangling link');
      expect(hexDistance(cell, other)).toBe(1);
      expect(neighborsOf(other)[(side + 3) % 6]).toBe(cell.id);
    });
    if (links.includes(null)) coastal += 1;
  }
  expect(coastal).toBe(30);
});

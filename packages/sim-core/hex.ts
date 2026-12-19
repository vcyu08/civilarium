import { id } from '@civilarium/contracts';
import type { Axial, TileId, TilePair } from '@civilarium/contracts';

/** M05: cells satisfy max(|q|, |r|, |q + r|) <= 5, which gives 1 + 3r(r + 1) = 91. */
export const RADIUS = 5;

/** East, south-east, south-west, west, north-west, north-east. Side i of a cell faces side i + 3 of its neighbor. */
export const directions: readonly Axial[] = [
  { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 }, { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
];

export interface Cell extends Axial {
  readonly id: TileId;
}

export const isLand = (q: number, r: number): boolean => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= RADIUS;

/** Every land cell, sorted by r then q, which is also ID order. */
export const cells: readonly Cell[] = (() => {
  const found: Cell[] = [];
  for (let r = -RADIUS; r <= RADIUS; r += 1) {
    for (let q = -RADIUS; q <= RADIUS; q += 1) {
      if (isLand(q, r)) found.push({ id: id<TileId>(found.length + 1), q, r });
    }
  }
  return found;
})();

const idByPosition = new Map(cells.map((cell) => [`${cell.q},${cell.r}`, cell.id]));

export const tileIdAt = (q: number, r: number): TileId | null => idByPosition.get(`${q},${r}`) ?? null;

export const neighborsOf = (cell: Axial): (TileId | null)[] =>
  directions.map((step) => tileIdAt(cell.q + step.q, cell.r + step.r));

export const hexDistance = (a: Axial, b: Axial): number =>
  (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

export const tilePair = (a: TileId, b: TileId): TilePair => (a < b ? [a, b] : [b, a]);
export const pairKey = ([a, b]: TilePair): string => `${a}-${b}`;
export const comparePairs = (a: TilePair, b: TilePair): number => a[0] - b[0] || a[1] - b[1];

import { tick } from '@civilarium/contracts';
import type { Terrain, Tile, TilePair } from '@civilarium/contracts';
import { cells, comparePairs, directions, neighborsOf, tilePair } from './hex.ts';
import { randomUint32, seedKey, streams } from './random.ts';
import type { SeedKey } from './random.ts';

// Cells taken from each ranking. Ranking instead of thresholds gives every seed the same mix of terrain.
const ROCK_CELLS = 8;
const HILL_CELLS = 18;
const FOREST_CELLS = 22;

// Noise needs cells up to two steps past the coast, so it is drawn on a larger square.
const REACH = 7;
const WIDTH = 2 * REACH + 1;
const square = (q: number, r: number): number => (r + REACH) * WIDTH + (q + REACH);

/** Smooth noise from 0 to 1000 per cell, in integers: random values averaged twice with their neighbors. */
function noiseField(key: SeedKey, channel: number): number[] {
  let grid = Array.from({ length: WIDTH * WIDTH }, (_, i) => randomUint32(key, streams.terrain, tick(0), i, channel) >>> 16);
  for (let pass = 0; pass < 2; pass += 1) {
    const before = grid;
    grid = before.map((own, i) => {
      const r = Math.floor(i / WIDTH) - REACH;
      const q = (i % WIDTH) - REACH;
      let sum = own * 2;
      for (const step of directions) {
        const inside = Math.abs(q + step.q) <= REACH && Math.abs(r + step.r) <= REACH;
        sum += inside ? before[square(q + step.q, r + step.r)] ?? own : own;
      }
      return sum;
    });
  }
  const values = cells.map((cell) => grid[square(cell.q, cell.r)] ?? 0);
  const low = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - low);
  return values.map((value) => Math.floor(((value - low) * 1000) / range));
}

/** Indexes of `values` from highest to lowest, ties by index. */
const ranked = (values: readonly number[]): number[] =>
  values.map((_, i) => i).sort((a, b) => (values[b] ?? 0) - (values[a] ?? 0) || a - b);

/** Picks the far bank: cells past a wandering line across the island. The river runs along its edge. */
function farBank(key: SeedKey): boolean[] {
  const draw = (index: number): number => randomUint32(key, streams.terrain, tick(0), index, 3);
  const side = draw(0) % 6;
  const wander: number[] = [];
  let offset = 0;
  for (let i = 0; i < 11; i += 1) {
    offset = Math.max(-1, Math.min(1, offset + (draw(i + 1) % 3) - 1));
    wander.push(offset);
  }
  return cells.map(({ q, r }) => {
    const axis = [q, r, q + r][side % 3] ?? 0;
    const along = side % 3 === 0 ? r : q;
    return (side < 3 ? axis : -axis) >= 3 + (wander[along + 5] ?? 0);
  });
}

export function riverBetween(far: readonly boolean[]): TilePair[] {
  const river: TilePair[] = [];
  for (const cell of cells) {
    for (const neighbor of neighborsOf(cell)) {
      if (neighbor !== null && neighbor > cell.id && far[neighbor - 1] !== far[cell.id - 1]) river.push(tilePair(cell.id, neighbor));
    }
  }
  return river.sort(comparePairs);
}

/** Paints terrain from seeded noise fields (TDD M05). */
export function paintTerrain(seed: string): { readonly tiles: Tile[]; readonly river: TilePair[] } {
  const key = seedKey(seed);
  const height = noiseField(key, 0);
  const soil = noiseField(key, 1);
  const moisture = noiseField(key, 2);

  const terrain = new Array<Terrain>(cells.length).fill('grass');
  const byHeight = ranked(height);
  byHeight.slice(0, ROCK_CELLS).forEach((i) => { terrain[i] = 'rock'; });
  byHeight.slice(ROCK_CELLS, ROCK_CELLS + HILL_CELLS).forEach((i) => { terrain[i] = 'hills'; });
  ranked(moisture).filter((i) => terrain[i] === 'grass').slice(0, FOREST_CELLS).forEach((i) => { terrain[i] = 'forest'; });

  const tiles = cells.map((cell, i): Tile => ({
    ...cell,
    terrain: terrain[i] ?? 'grass',
    height: height[i] ?? 0,
    soil: soil[i] ?? 0,
    moisture: moisture[i] ?? 0,
    neighbors: neighborsOf(cell),
  }));
  return { tiles, river: riverBetween(farBank(key)) };
}

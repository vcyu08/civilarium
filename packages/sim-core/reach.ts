import type { Tile, TileId, TilePair } from '@civilarium/contracts';
import { pairKey, tilePair } from './hex.ts';

export interface Reached {
  readonly distance: number;
  /** The previous cell on the route, or null at the start. */
  readonly from: TileId | null;
}

/** Breadth-first search over neighboring cells. Visits neighbors in ID order, so equal routes always tie the same way. */
export function reach(tiles: readonly Tile[], start: TileId, passable: (edge: string) => boolean): Map<TileId, Reached> {
  const reached = new Map<TileId, Reached>([[start, { distance: 0, from: null }]]);
  const queue = [start];
  for (const current of queue) {
    const distance = (reached.get(current)?.distance ?? 0) + 1;
    const next = (tiles[current - 1]?.neighbors ?? []).filter((n) => n !== null).sort((a, b) => a - b);
    for (const neighbor of next) {
      if (reached.has(neighbor) || !passable(pairKey(tilePair(current, neighbor)))) continue;
      reached.set(neighbor, { distance, from: current });
      queue.push(neighbor);
    }
  }
  return reached;
}

export const edgeSet = (pairs: readonly TilePair[]): ReadonlySet<string> => new Set(pairs.map(pairKey));

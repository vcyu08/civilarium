import type { Edge, TileId, WorldView } from '@civilarium/contracts';
import { cells, hexDistance } from './hex.ts';

export interface Route {
  /** Every cell walked through, both ends included. */
  readonly tiles: readonly TileId[];
  /** One way. */
  readonly minutes: number;
}

interface Step {
  readonly to: TileId;
  readonly cost: number;
}

interface Visit {
  cost: number;
  from: TileId | null;
  done: boolean;
}

function linksOf(edges: readonly Edge[]): Map<TileId, Step[]> {
  const links = new Map<TileId, Step[]>();
  const link = (from: TileId, to: TileId, cost: number) => {
    const steps = links.get(from);
    if (steps) steps.push({ to, cost });
    else links.set(from, [{ to, cost }]);
  };
  for (const { endpoints: [a, b], costMinutes } of edges) {
    link(a, b, costMinutes);
    link(b, a, costMinutes);
  }
  return links;
}

/**
 * A* over open edges (TDD M05). The heuristic is hex distance times the cheapest edge, which never overestimates.
 * Among equal routes each cell is reached from its lowest-ID predecessor. To make that hold, the search goes on
 * until nothing left could still tie with the goal.
 */
export function findRoute(edges: readonly Edge[], start: TileId, goal: TileId): Route | null {
  const open = edges.filter((e) => e.disabledUntil === null);
  const goalCell = cells[goal - 1];
  if (!goalCell) return null;
  const cheapest = open.reduce((least, e) => Math.min(least, e.costMinutes), Infinity);
  const remaining = (tile: TileId): number => {
    const cell = cells[tile - 1];
    return cell && tile !== goal ? hexDistance(cell, goalCell) * cheapest : 0;
  };
  const links = linksOf(open);
  const visits = new Map<TileId, Visit>([[start, { cost: 0, from: null, done: false }]]);

  for (;;) {
    let best: { tile: TileId; visit: Visit; estimate: number } | null = null;
    for (const [tile, visit] of visits) {
      if (visit.done) continue;
      const estimate = visit.cost + remaining(tile);
      if (!best || estimate < best.estimate || (estimate === best.estimate && tile < best.tile)) best = { tile, visit, estimate };
    }
    if (!best || best.estimate > (visits.get(goal)?.cost ?? Infinity)) break;
    best.visit.done = true;
    for (const { to, cost } of links.get(best.tile) ?? []) {
      const total = best.visit.cost + cost;
      const known = visits.get(to);
      if (!known) visits.set(to, { cost: total, from: best.tile, done: false });
      else if (total < known.cost) Object.assign(known, { cost: total, from: best.tile, done: false });
      else if (total === known.cost && known.from !== null && best.tile < known.from) known.from = best.tile;
    }
  }

  const end = visits.get(goal);
  if (!end) return null;
  const tiles: TileId[] = [];
  for (let at: TileId | null = goal; at !== null; at = visits.get(at)?.from ?? null) tiles.unshift(at);
  return { tiles, minutes: end.cost };
}

interface Cache {
  readonly version: number;
  readonly routes: Map<string, Route | null>;
}

/** Routes by endpoints, for one topology version. Derived, so it stays out of the world, its hash and its saves. */
const caches = new WeakMap<WorldView, Cache>();

export function routeBetween(world: WorldView, start: TileId, goal: TileId): Route | null {
  let cache = caches.get(world);
  if (cache?.version !== world.topologyVersion) {
    cache = { version: world.topologyVersion, routes: new Map() };
    caches.set(world, cache);
  }
  const key = `${start}>${goal}`;
  const cached = cache.routes.get(key);
  if (cached !== undefined) return cached;
  const route = findRoute(world.edges, start, goal);
  cache.routes.set(key, route);
  return route;
}

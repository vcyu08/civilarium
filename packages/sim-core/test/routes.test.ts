import { expect, test } from 'vitest';
import { id, tick } from '@civilarium/contracts';
import type { Edge, EdgeId, TileId } from '@civilarium/contracts';
import { addEdge, closeEdge, reopenEdges } from '../edges.ts';
import { cells, neighborsOf, tilePair } from '../hex.ts';
import { findRoute, routeBetween } from '../routes.ts';
import { createVillage } from '../village.ts';
import { at, village } from './building.ts';

const edge = (a: TileId, b: TileId, costMinutes = 10): Edge =>
  ({ id: id<EdgeId>(1), endpoints: tilePair(a, b), mode: 'path', costMinutes, disabledUntil: null });

/** Every joined pair's cheapest cost, by repeated relaxation. It shares no code with the router. */
function costsFrom(edges: readonly Edge[], start: TileId): Map<TileId, number> {
  const costs = new Map<TileId, number>([[start, 0]]);
  for (let changed = true; changed;) {
    changed = false;
    for (const { endpoints: [a, b], costMinutes } of edges) {
      for (const [from, to] of [[a, b], [b, a]] as const) {
        const cost = (costs.get(from) ?? Infinity) + costMinutes;
        if (cost < (costs.get(to) ?? Infinity)) { costs.set(to, cost); changed = true; }
      }
    }
  }
  return costs;
}

test('routes cost what an exhaustive search finds, on 40 random networks with mixed edge costs', () => {
  let state = 7;
  const next = (below: number) => { state = (state * 48271) % 2147483647; return state % below; };
  for (let run = 0; run < 40; run += 1) {
    const edges = cells.flatMap((cell) => neighborsOf(cell)
      .filter((n): n is TileId => n !== null && n > cell.id && next(100) < 45)
      .map((n) => edge(cell.id, n, next(3) === 0 ? 5 : 10)));
    const start = cells[next(cells.length)]?.id ?? at(0, 0);
    const costs = costsFrom(edges, start);
    for (const cell of cells) {
      const route = findRoute(edges, start, cell.id);
      expect(route?.minutes).toBe(costs.get(cell.id));
      if (!route) continue;
      expect([route.tiles[0], route.tiles.at(-1)]).toEqual([start, cell.id]);
      const walked = route.tiles.slice(1).map((t, i) => {
        const [a, b] = tilePair(route.tiles[i] ?? t, t);
        return edges.find(({ endpoints }) => endpoints[0] === a && endpoints[1] === b)?.costMinutes ?? NaN;
      });
      expect(walked.reduce((sum, cost) => sum + cost, 0)).toBe(route.minutes);
    }
  }
});

test('equal routes tie toward the lower cell ID, whatever order the edges come in', () => {
  // Two ways round from (0,0) to (1,1): by (0,1) or by (1,0). (1,0) is in the earlier row, so its ID is lower.
  const edges = [edge(at(0, 0), at(0, 1)), edge(at(0, 1), at(1, 1)), edge(at(0, 0), at(1, 0)), edge(at(1, 0), at(1, 1))];
  for (const order of [edges, [...edges].reverse()]) {
    expect(findRoute(order, at(0, 0), at(1, 1))).toEqual({ tiles: [at(0, 0), at(1, 0), at(1, 1)], minutes: 20 });
  }
});

test('a route to the same cell is empty, and an unjoined cell has none', () => {
  expect(findRoute([], at(0, 0), at(0, 0))).toEqual({ tiles: [at(0, 0)], minutes: 0 });
  expect(findRoute([], at(0, 0), at(0, 1))).toBeNull();
});

test('a new edge reroutes at once, because the topology version rises', () => {
  const world = createVillage('aurel');
  // House (-1,1) to the well goes by the hall until the direct edge is built.
  expect(routeBetween(world, at(-1, 1), at(0, 1))?.minutes).toBe(20);
  const version = world.topologyVersion;
  addEdge(world, tilePair(at(-1, 1), at(0, 1)));
  expect(world.topologyVersion).toBe(version + 1);
  expect(routeBetween(world, at(-1, 1), at(0, 1))?.minutes).toBe(10);
});

test('repeated requests are answered from the cache until the topology changes', () => {
  const world = village();
  const route = routeBetween(world, at(0, 0), at(0, 5));
  expect(routeBetween(world, at(0, 0), at(0, 5))).toBe(route);
  addEdge(world, tilePair(at(0, 2), at(1, 2)));
  expect(routeBetween(world, at(0, 0), at(0, 5))).not.toBe(route);
  expect(routeBetween(world, at(0, 0), at(0, 5))).toEqual(route);
});

test('a closed edge carries nobody until it reopens', () => {
  const world = village();
  const south = world.edges.find((e) => e.endpoints[0] === at(0, 3));
  if (!south) throw new Error('no edge');
  closeEdge(world, south.id, tick(6));
  const closed = world.topologyVersion;
  expect(routeBetween(world, at(0, 0), at(0, 5))).toBeNull();
  world.tick = tick(4);
  reopenEdges(world);
  expect([routeBetween(world, at(0, 0), at(0, 5)), world.topologyVersion]).toEqual([null, closed]);
  world.tick = tick(8);
  reopenEdges(world);
  expect(routeBetween(world, at(0, 0), at(0, 5))?.minutes).toBe(50);
  expect(world.topologyVersion).toBe(closed + 1);
});

test('only an edge over the river is a bridge', () => {
  const world = createVillage('aurel');
  addEdge(world, tilePair(at(0, -3), at(0, -2)));
  addEdge(world, tilePair(at(0, -2), at(0, -1)));
  expect(world.edges.slice(-2).map((e) => e.mode)).toEqual(['bridge', 'path']);
  expect(world.edges.slice(0, -2).every((e) => e.mode === 'path')).toBe(true);
});

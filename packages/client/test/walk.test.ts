import { expect, test } from 'vitest';
import type { World } from '@civilarium/contracts';
import { createVillage, tileIdAt } from '@civilarium/sim-core';
import { centerOf } from '../layout.ts';
import { routesIn } from '../walk.ts';
import type { Route } from '../walk.ts';
import { Walkers } from '../walkers.ts';
import type { Figure } from '../walkers.ts';

const world = createVillage('aurel');
const tileAt = (w: World, q: number, r: number) => {
  const tile = w.map.tiles[(tileIdAt(q, r) ?? 0) - 1];
  if (!tile) throw new Error('ocean');
  return tile;
};
const farm = world.buildings.find((b) => b.type === 'farm');
const farmRoutes = (): Route[] => routesIn(world).filter((r) => r.key.startsWith(`${farm?.id}:`));
const away = (f: { x: number; z: number }, q: number, r: number): number => {
  const c = centerOf(tileAt(world, q, r));
  return Math.hypot(f.x - c.x, f.z - c.z);
};

test('a route starts at a house door and ends inside the farm', () => {
  const routes = farmRoutes();
  expect(routes).toHaveLength(4);
  const homes = [[-1, 0], [0, -1], [1, -1], [-1, 1]] as const;
  for (const { points } of routes) {
    const [first, last] = [points[0], points.at(-1)];
    if (!first || !last) throw new Error('no points');
    expect(homes.some(([q, r]) => away(first, q, r) < 0.6)).toBe(true);
    expect(away(last, 1, 0)).toBeLessThan(0.6);
  }
});

test('walkers go round the hall instead of through it', () => {
  for (const { points } of farmRoutes()) {
    for (let i = 1; i < points.length; i += 1) {
      const [a, b] = [points[i - 1], points[i]];
      if (!a || !b) throw new Error('no points');
      for (let t = 0; t <= 1; t += 0.1) {
        expect(away({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0, 0)).toBeGreaterThan(0.65);
      }
    }
  }
});

test('a worker walks from the house to the farm, works, and walks home', () => {
  const [route] = farmRoutes();
  if (!route) throw new Error('no route');
  const walkers = new Walkers();
  walkers.setRoutes([route]);
  const track: (Figure | null)[] = [];
  for (let i = 0; i < 1500; i += 1) {
    walkers.step(1 / 50);
    track.push(walkers.figures()[0] ?? null);
  }
  const firstSeen = track.findIndex((f) => f !== null);
  const arrived = track.findIndex((f) => f !== null && away(f, 1, 0) < 0.6);
  const homeAgain = track.findIndex((f, i) => i > arrived && f === null);
  expect(firstSeen).toBeGreaterThanOrEqual(0);
  expect(arrived).toBeGreaterThan(firstSeen + 50);
  expect(homeAgain).toBeGreaterThan(arrived + 50);
  for (let i = firstSeen + 1; i < homeAgain; i += 1) {
    const [a, b] = [track[i - 1], track[i]];
    if (!a || !b) throw new Error('the walker vanished on the way');
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.03);
  }
});

test('a worker whose route changes finishes the old walk first', () => {
  const [a, b] = farmRoutes();
  if (!a || !b) throw new Error('no route');
  const walkers = new Walkers();
  walkers.setRoutes([a]);
  for (let i = 0; i < 100; i += 1) walkers.step(1 / 50);
  const before = walkers.figures()[0];
  walkers.setRoutes([{ ...b, key: a.key }]);
  walkers.step(1 / 50);
  const after = walkers.figures()[0];
  if (!before || !after) throw new Error('no walker');
  expect(Math.hypot(before.x - after.x, before.z - after.z)).toBeLessThan(0.03);
});

test('with less motion, workers stand at their work', () => {
  const routes = farmRoutes();
  const walkers = new Walkers();
  walkers.setRoutes(routes);
  const before = walkers.figures(true);
  walkers.step(3);
  expect(walkers.figures(true)).toEqual(before);
  expect(before).toHaveLength(4);
  for (const figure of before) expect(away(figure, 1, 0)).toBeLessThan(0.6);
});

test('a worker who loses the job leaves the map', () => {
  const routes = farmRoutes();
  const walkers = new Walkers();
  walkers.setRoutes(routes);
  for (let i = 0; i < 400; i += 1) walkers.step(1 / 50);
  expect(walkers.figures()).toHaveLength(4);
  walkers.setRoutes(routes.slice(0, 1));
  expect(walkers.figures()).toHaveLength(1);
});

test('Task 12: every walk belongs to a living citizen and ends where their card says to find them', async () => {
  const { describeCitizen, whereIs } = await import('../citizen.ts');
  const { outings } = await import('@civilarium/runtime/messages');
  const routes = routesIn(world);
  const living = world.citizens.filter((c) => c.status === 'living');
  expect(new Set(routes.map((r) => r.citizen)).size).toBe(routes.length);
  expect(routes.length).toBe(living.length);
  for (const { citizen } of outings(world)) {
    const card = describeCitizen(world, citizen as never);
    expect(card?.closed).toBeNull();
    expect(whereIs(world, citizen)).toBe(outings(world).find((o) => o.citizen === citizen)?.tiles.at(-1));
  }
});

test('a child at play walks a few steps from the door and back', () => {
  const tam = world.citizens.find((c) => c.name === 'Tam');
  const route = routesIn(world).find((r) => r.citizen === tam?.id);
  expect(route?.points).toHaveLength(2);
  const walkers = new Walkers();
  walkers.setRoutes(route ? [route] : []);
  walkers.step(0.5);
  expect(walkers.figures().map((f: Figure) => f.look)).toEqual([tam?.id]);
});

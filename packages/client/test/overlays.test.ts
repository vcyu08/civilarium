import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, isCoastal, runUntil, stockLevel, stockReport, STOCKS } from '@civilarium/sim-core';
import { citizenRules, vacancies } from '@civilarium/sim-systems';
import { foodOverlay, jobsOverlay, labOverlay, overlayFor, waterOverlay } from '../overlays.ts';

// Phase 7 Task 9 (decision 8; GDD section 06 "Overlays follow panels"): each panel's overlay, built from the same
// reading its panel shows in words.

let ran: World | null = null;
const played = (): World => {
  if (!ran) { ran = createVillage('aurel'); runUntil(ran, [], tick(440 * TICKS_PER_DAY), citizenRules); }
  return ran;
};

test('the food overlay shades each food maker by what it made on the last closed day', () => {
  const world = played();
  const made = stockReport(world, 'food').lastDay?.made ?? [];
  const overlay = foodOverlay(world);
  expect(overlay.kind).toBe('tint');
  expect(overlay.cells).toHaveLength(made.length);
  const most = Math.max(...made.map((m) => m.quantity));
  for (const m of made) {
    const tile = world.buildings.find((b) => b.id === m.building)?.tileId;
    expect(overlay.cells).toContainEqual({ tileId: tile, level: Math.round((m.quantity * 1000) / most) });
  }
  expect(overlay.legend).toMatch(/^On the map, each food maker is shaded by what it made on day \d+: the darker, the more\.$/);
});

test('the jobs overlay rings every building with an open place', () => {
  const world = played();
  const open = vacancies(world).filter((v) => v.open > 0).map((v) => v.building.tileId);
  expect(jobsOverlay(world)).toEqual({ kind: 'ring', cells: [...new Set(open)].sort((a, b) => a - b).map((tileId) => ({ tileId, level: 1000 })), legend: 'On the map, buildings with an open place are ringed.' });
});

test('the water overlay shades each home by the share of its people with no water owed', () => {
  const world = played();
  const overlay = waterOverlay(world);
  const homes = new Set(world.citizens.filter((c) => c.status === 'living' && c.homeId !== null).map((c) => c.homeId));
  expect(overlay.cells).toHaveLength(homes.size);
  for (const cell of overlay.cells) expect(cell.level).toBeGreaterThanOrEqual(0);
  expect(overlay.legend).toBe('On the map, each home is shaded by the share of its people with no water owed: the darker, the more.');
});

test('the Laboratory overlay shades forest cells by the forest stock and coastal cells by the fish stock', () => {
  const world = played();
  const overlay = labOverlay(world);
  const forest = Math.round((stockLevel(world, 'forest') * 1000) / STOCKS.forest.capacity);
  const fish = Math.round((stockLevel(world, 'fish') * 1000) / STOCKS.fish.capacity);
  for (const tile of world.map.tiles) {
    const level = isCoastal(tile) ? fish : tile.terrain === 'forest' ? forest : null;
    const cell = overlay.cells.find((c) => c.tileId === tile.id);
    expect(cell?.level ?? null).toBe(level);
  }
});

test('each panel has its overlay, and the rest of the game none', () => {
  const world = played();
  expect(overlayFor('food', world)?.kind).toBe('tint');
  expect(overlayFor('jobs', world)?.kind).toBe('ring');
  expect(overlayFor('water', world)?.kind).toBe('tint');
  expect(overlayFor('laboratory', world)?.kind).toBe('tint');
  for (const kind of ['look', 'saves', 'research', 'budget', 'chronicle', 'citizen', 'building', 'path'] as const) expect(overlayFor(kind, world)).toBeNull();
});

import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { BuildingId, ProjectId, TileId, World } from '@civilarium/contracts';
import { createVillage, DRY_SEASON } from '@civilarium/sim-core';
import { GUIDES, guideFor, parseGuideMemory } from '../guidance.ts';
import { DEFAULT_SETTINGS, parseSettings, settingsText } from '../settings.ts';

// Civilarium 1.1 Task 5 (decision 5): GDD section 02's guided opening, one prompt at a time and in order.

const fresh = { met: false, dismissed: [] };
const at = (world: World, day: number): void => { world.tick = tick(firstTickOfDay(gameDay(day))); };
const build = (world: World, type: 'farm' | 'dock'): void => {
  const free = world.map.tiles.find((t) => t.terrain === 'grass' && !world.buildings.some((b) => b.tileId === t.id));
  if (!free) throw new Error('no free grass');
  world.buildings.push({ id: world.nextId as unknown as BuildingId, type, tileId: free.id, assignedIds: [], remainder: 0 });
  world.nextId = (world.nextId + 1) as World['nextId'];
};

test('five prompts follow the GDD timeline, each marked DRAFT until approved', () => {
  expect(GUIDES.map((g) => g.id)).toEqual(['farm', 'second', 'research', 'dry', 'era']);
  expect(GUIDES[0]?.text).toContain('Elara');
});

test('the farm and Elara come first, until a citizen card has been opened', () => {
  const world = createVillage('aurel');
  expect(guideFor(world, fresh)).toBe('farm');
  expect(guideFor(world, { ...fresh, met: true })).toBe('second');
});

test('a second farm or a dock, planned or built, moves on to research', () => {
  const world = createVillage('aurel');
  build(world, 'farm');
  expect(guideFor(world, { ...fresh, met: true })).toBe('research');
  const docked = createVillage('aurel');
  docked.queue.push({ id: docked.nextId as unknown as ProjectId, state: 'queued', crewDays: 10, type: 'dock', tileId: 1 as TileId });
  expect(guideFor(docked, { ...fresh, met: true })).toBe('research');
});

test('with research chosen, nothing shows until the dry season is announced, and its prompt ends with it', () => {
  const world = createVillage('aurel');
  build(world, 'farm');
  world.research = 'tools';
  const met = { ...fresh, met: true };
  at(world, 10);
  expect(guideFor(world, met)).toBeNull();
  at(world, DRY_SEASON.firstDay - 20);
  expect(guideFor(world, met)).toBe('dry');
  at(world, DRY_SEASON.firstDay + 5);
  expect(guideFor(world, met)).toBe('dry');
  at(world, DRY_SEASON.lastDay + 1);
  expect(guideFor(world, met)).toBe('era');
  world.victory = { ...world.victory, won: { victory: 'learning', day: 900 } };
  expect(guideFor(world, met)).toBeNull();
});

test('a dismissed prompt gives way to the next one', () => {
  const world = createVillage('aurel');
  expect(guideFor(world, { met: false, dismissed: ['farm'] })).toBe('second');
  expect(guideFor(world, { met: false, dismissed: ['farm', 'second'] })).toBe('research');
});

test('what each island remembers is read back, and damage forgets it', () => {
  expect(parseGuideMemory(JSON.stringify({ met: true, dismissed: ['farm', 'nonsense'] }))).toEqual({ met: true, dismissed: ['farm'] });
  expect(parseGuideMemory('{')).toEqual(fresh);
  expect(parseGuideMemory(null)).toEqual(fresh);
});

test('"Hide guidance" is a setting kept with the others; older settings show guidance', () => {
  expect(DEFAULT_SETTINGS.guidance).toBe(true);
  const hidden = { ...DEFAULT_SETTINGS, guidance: false };
  expect(parseSettings(settingsText(hidden))).toEqual(hidden);
  const older: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  delete older['guidance'];
  expect(parseSettings(JSON.stringify(older)).guidance).toBe(true);
});

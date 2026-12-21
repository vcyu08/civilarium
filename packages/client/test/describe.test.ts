import { expect, test } from 'vitest';
import { id } from '@civilarium/contracts';
import type { ProjectId, World } from '@civilarium/contracts';
import { createVillage, tileIdAt } from '@civilarium/sim-core';
import { describeTile } from '../describe.ts';

const at = (q: number, r: number) => {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error('ocean');
  return tile;
};

test('a building shows its name, its workers and its ground', () => {
  expect(describeTile(createVillage('aurel'), at(1, 0))).toEqual({ title: 'Farm', lines: ['4 of 4 workers', 'Fertile grass'] });
});

test('empty ground says so, and names the coast', () => {
  expect(describeTile(createVillage('aurel'), at(0, 5))).toEqual({ title: 'Grass', lines: ['Nothing built here', 'On the coast'] });
});

test('a planned building says whether work has started', () => {
  const world: World = createVillage('aurel');
  world.queue = [{ id: id<ProjectId>(99), state: 'queued', crewDays: 24, type: 'dock', tileId: at(0, 5) }];
  expect(describeTile(world, at(0, 5)).lines[0]).toBe('Waiting for the crew');
  world.queue = [{ id: id<ProjectId>(99), state: 'active', crewDays: 10, type: 'dock', tileId: at(0, 5) }];
  expect(describeTile(world, at(0, 5))).toEqual({ title: 'Planned dock', lines: ['Being built', 'Grass', 'On the coast'] });
});

test('the dry season shows as text too', () => {
  const world = { ...createVillage('aurel'), tick: 1440 as World['tick'] };
  expect(describeTile(world, at(1, 0)).lines).toContain('Dry season: smaller harvest');
});

test('Phase 3 Task 2: a quarry names what its seam holds, and says when it is worked out', async () => {
  const { allocateId } = await import('@civilarium/contracts');
  const { createVillage, openSeams, post } = await import('@civilarium/sim-core');
  const world = createVillage('aurel');
  const { id, cursor } = allocateId(world.nextId);
  world.nextId = cursor;
  const quarry = { id: id as never, type: 'quarry' as const, tileId: 59 as never, assignedIds: [], remainder: 0 };
  world.buildings.push(quarry);
  expect(describeTile(world, quarry.tileId).lines).toContain('Seam: 1,200 of 1,200 stone left');
  openSeams(world, quarry);
  post(world, { causeId: 'test', transfers: [60, 69].map((cell) => ({ source: `store:seam:${cell}` as const, destination: 'external:test' as const, commodity: 'stone' as const, quantity: 600_000 as never })) });
  expect(describeTile(world, quarry.tileId).lines).toContain('Worked out: the seam is spent');
});

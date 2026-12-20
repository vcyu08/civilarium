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

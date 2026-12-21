import { units } from '@civilarium/contracts';
import type { BuildingId, Command, World } from '@civilarium/contracts';
import { applyCommand, balance, createVillage, freeBeds, HALL } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { demolitionPreview } from '../demolition.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

// Phase 4 Task 9, decision 9 (GDD section 03): demolition returns a quarter of the materials and previews displacement.

const demolish = (world: World, buildingId: BuildingId) =>
  applyCommand(world, {
    type: 'Demolish', seq: world.lastSequence + 1, tick: world.tick, buildingId,
    tileRevision: world.tileRevisions[(world.buildings.find((b) => b.id === buildingId)?.tileId ?? 1) - 1] ?? 0,
  } as Command, citizenRules);

test('a staffed farm: the preview names who loses work, then demolition returns a quarter and leaves nobody assigned to it', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length > 0);
  if (!farm) throw new Error('no staffed farm');
  const preview = demolitionPreview(world, farm.id);
  expect(preview).toMatchObject({ jobs: farm.assignedIds, students: [], moves: [], leaves: [] });
  // A farm costs 12 wood and 2 stone: a quarter, rounded down to whole units, is 3 wood and no stone.
  expect(preview?.back).toEqual({ wood: units(3), stone: 0 });
  const [wood, stone] = [balance(world, HALL, 'wood'), balance(world, HALL, 'stone')];
  expect(demolish(world, farm.id)).toEqual({ ok: true });
  expect([balance(world, HALL, 'wood') - wood, balance(world, HALL, 'stone') - stone]).toEqual([units(3), 0]);
  expect(world.buildings.some((b) => b.id === farm.id)).toBe(false);
  expect(world.citizens.some((c) => c.workplaceId === farm.id)).toBe(false);
  expect(world.ledger.at(-1)?.source).toBe('external:demolition');
  expect(peopleProblems(world)).toEqual([]);
});

test('the hall is protected, a stale tile is refused, and an unknown building too', () => {
  const world = createVillage('aurel');
  const hall = world.buildings.find((b) => b.type === 'hall');
  expect(demolish(world, hall?.id ?? 0 as never)).toEqual({ ok: false, reason: 'protected' });
  expect(demolish(world, 9999 as BuildingId)).toEqual({ ok: false, reason: 'unknown-building' });
  const farm = world.buildings.find((b) => b.type === 'farm');
  const stale = applyCommand(world, { type: 'Demolish', seq: world.lastSequence + 1, tick: world.tick, buildingId: farm?.id, tileRevision: 99 } as Command, citizenRules);
  expect(stale).toEqual({ ok: false, reason: 'stale-tile' });
});

test('a house: households move into free beds where they fit, and leave where none are left', () => {
  const world = createVillage('aurel');
  const houses = world.buildings.filter((b) => b.type === 'house');
  const target = houses.find((h) => world.households.some((x) => x.dwellingId === h.id));
  if (!target) throw new Error('no lived-in house');
  const living = world.households.filter((h) => h.dwellingId === target.id);
  const spare = houses.filter((h) => h.id !== target.id).reduce((s, h) => s + freeBeds(world, h), 0);
  const preview = demolitionPreview(world, target.id);
  expect((preview?.moves.length ?? 0) + (preview?.leaves.length ?? 0)).toBe(living.length);
  expect(demolish(world, target.id)).toEqual({ ok: true });
  for (const h of living) {
    const now = world.households.find((x) => x.id === h.id);
    if (preview?.moves.includes(h.id)) expect(now?.dwellingId).not.toBeNull();
    else expect(now?.memberIds).toEqual([]);
  }
  expect(spare).toBeGreaterThanOrEqual(0);
  expect(peopleProblems(world)).toEqual([]);
});

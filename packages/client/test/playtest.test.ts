import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import { createVillage, rollingCoverage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { activeMinutes, droughtOutcome, isPlaytest, Recorder } from '../playtest.ts';

// Phase 6 Task 12 (decision 9, GDD section 08): the newcomer test's local session summary.

test('playtest mode is asked for in the address', () => {
  expect(isPlaytest('?playtest')).toBe(true);
  expect(isPlaytest('?greybox')).toBe(false);
});

test('active minutes count each minute with any input in it, from consent', () => {
  const start = 1_000;
  expect(activeMinutes([], start)).toBe(0);
  // Two inputs in minute 0, one in minute 1, nothing for ten minutes, one in minute 12.
  expect(activeMinutes([1_500, 30_000, 61_000 + start, 12 * 60_000 + start + 5], start)).toBe(3);
});

test("the first drought's outcome is read once the dry season has closed, from the world's own records", () => {
  const world = createVillage('aurel');
  // The dry season is days 361 to 450; it has closed once day 450 has, at tick 450 x 4.
  runUntil(world, [], tick(449 * 4), citizenRules);
  expect(droughtOutcome(world)).toBeNull();
  runUntil(world, [], tick(450 * 4), citizenRules);
  const outcome = droughtOutcome(world);
  // A passive village misses meals in the dry season (GDD section 08, greybox test).
  expect(outcome?.missedFood).toBeGreaterThan(0);
  expect(outcome).toMatchObject({ firstDay: 361, lastDay: 450, foodCoverage: rollingCoverage(world, 'food', 90) });
  expect(outcome?.residentsBefore).toBeGreaterThan(0);
});

test('the recorder keeps the first valid building, branches, bookmarks and the device, and nothing before consent', () => {
  const world = createVillage('aurel');
  const recorder = new Recorder(0);
  recorder.input(500, 'touch');
  recorder.world(world, 600);
  expect(recorder.summary(600)).toMatchObject({ firstBuilding: null, branchesTried: 0, bookmarks: 0, device: 'touch', activeMinutes: 1 });
  const planned = { ...world, queue: [{ id: 99, type: 'dock', tileId: 9, progress: 0 }] } as never;
  recorder.world(planned, 95_000);
  recorder.world({ ...world, branchId: 'b2' }, 100_000);
  recorder.world({ ...world, branchId: 'b3' }, 110_000);
  recorder.world({ ...world, branchId: 'b2' }, 120_000);
  recorder.bookmark();
  const summary = recorder.summary(130_000);
  expect(summary.firstBuilding).toEqual({ seconds: 95, day: 1 });
  expect(summary.branchesTried).toBe(2);
  expect(summary.bookmarks).toBe(1);
  expect(JSON.parse(JSON.stringify(summary))).toEqual(summary);
});

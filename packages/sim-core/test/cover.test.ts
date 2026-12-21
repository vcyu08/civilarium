import { recipes } from '@civilarium/content';
import { dayOfTick, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Building, Citizen, World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { isSick } from '../people.ts';
import { dailyOutput } from '../production.ts';
import { laborAt } from '../skill.ts';
import { crewSize, fillJobs, shiftsAt } from '../staffing.ts';
import { commutes } from '../view.ts';
import { createVillage } from '../village.ts';
import { depart } from './building.ts';

// Phase 2 decision 7: an idle adult covers a sick worker's place until they return, at the 0.6 starting ramp, and
// covering counts as meeting the job requirement. The sick stay home (M15).

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const buildingOf = (world: World, type: string): Building => {
  const found = world.buildings.find((b) => b.type === type);
  if (!found) throw new Error(`no ${type}`);
  return found;
};
/** Ill from today for ten days, so back at work on day 12. */
const fallIll = (world: World, ...names: readonly string[]) => {
  world.citizens = world.citizens.map((c) => (names.includes(c.name) ? { ...c, illnessUntil: firstTickOfDay(gameDay(12)) } : c));
};
const output = (world: World, type: 'farm' | 'well') => {
  const building = buildingOf(world, type);
  return dailyOutput(recipes[type], shiftsAt(world, building).length, dayOfTick(world.tick), 0, laborAt(world, building)).quantity;
};
const shiftNames = (world: World, type: string) =>
  shiftsAt(world, buildingOf(world, type)).map((s) => [world.citizens.find((c) => c.id === s.citizenId)?.name, s.ramp]);

test('a resident is sick until the tick their illness ends', () => {
  const world = createVillage('aurel');
  fallIll(world, 'Elara');
  expect(isSick(named(world, 'Elara'), firstTickOfDay(gameDay(11)))).toBe(true);
  expect(isSick(named(world, 'Elara'), firstTickOfDay(gameDay(12)))).toBe(false);
  expect(isSick(named(world, 'Corin'), tick(0))).toBe(false);
});

test('Bram, the first idle adult, covers sick Elara at ramp 0.6, so the farm yields 21.590', () => {
  const world = createVillage('aurel');
  fallIll(world, 'Elara');
  expect(shiftNames(world, 'farm')).toEqual([['Bram', 600], ['Corin', 1000], ['Joss', 1000], ['Odo', 1000]]);
  expect(output(world, 'farm')).toBe(21_590);
  // She keeps her job: the place is hers when she returns.
  expect(named(world, 'Elara').workplaceId).toBe(buildingOf(world, 'farm').id);
});

test('with nobody idle a sick worker leaves the place empty: the farm yields 19.334 and a lone well keeper draws nothing', () => {
  const world = createVillage('aurel');
  depart(world, ['Bram', 'Nell', 'Yara'].map((name) => named(world, name).id));
  fallIll(world, 'Elara', 'Hedda');
  expect(output(world, 'farm')).toBe(19_334);
  expect(output(world, 'well')).toBe(0);
});

test('a covered well keeper meets the job requirement; under M02 the cover at ramp 0.6 draws 19.2', () => {
  const world = createVillage('aurel');
  fallIll(world, 'Hedda');
  expect(shiftNames(world, 'well')).toEqual([['Bram', 600]]);
  // Phase 3 decision 1: the well's β is 1, so 32 × 0.6.
  expect(output(world, 'well')).toBe(19_200);
});

test('covers go to the oldest building first, one place each', () => {
  const world = createVillage('aurel');
  depart(world, ['Nell', 'Yara'].map((name) => named(world, name).id));
  fallIll(world, 'Elara', 'Hedda');
  const [first, second] = [buildingOf(world, 'farm'), buildingOf(world, 'well')].sort((a, b) => a.id - b.id);
  if (!first || !second) throw new Error('no buildings');
  const covered = (b: Building) => shiftsAt(world, b).some((s) => s.citizenId === named(world, 'Bram').id);
  expect([covered(first), covered(second)]).toEqual([true, false]);
});

test('the sick stay home and their cover walks from his own home in their place', () => {
  const world = createVillage('aurel');
  fallIll(world, 'Elara');
  const walkers = commutes(world).filter((c) => c.building === buildingOf(world, 'farm').id);
  expect(walkers.map((w) => w.citizen)).toEqual(['Bram', 'Corin', 'Joss', 'Odo'].map((name) => named(world, name).id));
  expect(walkers.map((w) => w.worker)).toEqual([0, 1, 2, 3]);
});

test('a sick crew member does not build unless someone covers', () => {
  const world = createVillage('aurel');
  depart(world, ['Bram', 'Nell', 'Yara'].map((name) => named(world, name).id));
  fallIll(world, 'Lena');
  expect(crewSize(world)).toBe(3);
});

test('a sick job seeker is not hired; the next healthy one is', () => {
  const world = createVillage('aurel');
  depart(world, [named(world, 'Elara').id]);
  fallIll(world, 'Bram');
  fillJobs(world);
  expect(buildingOf(world, 'farm').assignedIds).toContain(named(world, 'Nell').id);
  expect(named(world, 'Bram').workplaceId).toBeNull();
});

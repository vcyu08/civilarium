import { BENEFITS, firstTickOfDay, gameDay, permille, tick } from '@civilarium/contracts';
import type { Benefit, Building, Citizen, CitizenId, Permille, World } from '@civilarium/contracts';
import { CHOICE, createVillage, JOB_BENEFITS, randomFraction, routeFromHome, runUntil, seedKey, stateHash, streams } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { die } from '../death.ts';
import { chooseJobs, noiseOf, utility } from '../jobs.ts';
import { citizenRules } from '../rules.ts';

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
const weights = (security: number, income: number, learning: number, relationships: number, creativity: number) =>
  ({ security, income, learning, relationships, creativity }) as Record<Benefit, Permille>;
const reweigh = (world: World, name: string, w: Record<Benefit, Permille>) => {
  world.citizens = world.citizens.map((c) => (c.name === name ? { ...c, weights: w } : c));
};
const jobOf = (world: World, name: string) => world.buildings.find((b) => b.id === named(world, name).workplaceId)?.type ?? null;

/** Aurel with the well keeper, one crew member and Bram gone: one place at the well and one in the crew are open. */
function twoOpenings(): World {
  const world = createVillage('aurel');
  for (const name of ['Hedda', 'Lena', 'Bram']) die(world, named(world, name).id);
  return world;
}

test('M09 by hand: Elara at the farm scores her weighted benefits, less 0.02 an edge, plus her keyed noise', () => {
  const world = createVillage('aurel');
  const elara = named(world, 'Elara');
  const farm = buildingOf(world, 'farm');
  const edges = (routeFromHome(world, elara, farm)?.tiles.length ?? 0) - 1;
  const benefits = BENEFITS.reduce((sum, b) => sum + elara.weights[b] * JOB_BENEFITS.farm[b], 0);
  // 0.15 × 0.8 + 0.05 × 0.5 + 0.4 × 0.2 + 0.15 × 0.5 + 0.25 × 0.2 = 0.35, in millionths.
  expect(benefits).toBe(350_000);
  const fraction = randomFraction(seedKey(world.seed), streams.decisions, world.tick, elara.id, farm.id);
  expect(noiseOf(world, elara.id, farm.id)).toBe(Math.floor(fraction * (2 * CHOICE.noise + 1)) - CHOICE.noise);
  expect(utility(world, elara, farm)).toBe(benefits - 20_000 * edges + noiseOf(world, elara.id, farm.id));
});

test('noise stays within ±0.01 over 10,000 keyed draws and averages near zero', () => {
  const world = createVillage('aurel');
  let sum = 0;
  for (let subject = 1; subject <= 10_000; subject++) {
    const noise = noiseOf(world, subject as CitizenId, 7);
    expect(Math.abs(noise)).toBeLessThanOrEqual(CHOICE.noise);
    sum += noise;
  }
  // The mean of 10,000 uniform draws on ±10,000 has a standard deviation of about 58; allow four.
  expect(Math.abs(sum / 10_000)).toBeLessThan(4 * 58);
});

test('leaving a job costs 0.08; taking one with no job does not', () => {
  const world = twoOpenings();
  const well = buildingOf(world, 'well');
  const corin = named(world, 'Corin');
  const nell = named(world, 'Nell');
  const base = (c: Citizen) => BENEFITS.reduce((sum, b) => sum + c.weights[b] * JOB_BENEFITS.well[b], 0)
    - 20_000 * ((routeFromHome(world, c, well)?.tiles.length ?? 0) - 1) + noiseOf(world, c.id, well.id);
  expect(utility(world, corin, well)).toBe(base(corin) - CHOICE.switchingCost);
  expect(utility(world, nell, well)).toBe(base(nell));
});

test('the same village and openings lead two citizens with different weights to different jobs', () => {
  const world = twoOpenings();
  reweigh(world, 'Nell', weights(1000, 0, 0, 0, 0));
  reweigh(world, 'Yara', weights(0, 0, 0, 0, 1000));
  chooseJobs(world, [named(world, 'Nell').id, named(world, 'Yara').id]);
  expect([jobOf(world, 'Nell'), jobOf(world, 'Yara')]).toEqual(['well', 'hall']);
  // And the other way round when their weights swap.
  const swapped = twoOpenings();
  reweigh(swapped, 'Nell', weights(0, 0, 0, 0, 1000));
  reweigh(swapped, 'Yara', weights(1000, 0, 0, 0, 0));
  chooseJobs(swapped, [named(swapped, 'Nell').id, named(swapped, 'Yara').id]);
  expect([jobOf(swapped, 'Nell'), jobOf(swapped, 'Yara')]).toEqual(['hall', 'well']);
});

test('reversing the order citizens are evaluated in changes nothing', () => {
  const run = (reverse: boolean) => {
    const world = twoOpenings();
    reweigh(world, 'Nell', weights(1000, 0, 0, 0, 0));
    reweigh(world, 'Yara', weights(1000, 0, 0, 0, 0));
    const ids = [named(world, 'Nell').id, named(world, 'Yara').id];
    chooseJobs(world, reverse ? ids.reverse() : ids);
    return world;
  };
  expect(stateHash(run(true))).toBe(stateHash(run(false)));
});

test('a conflict goes to the higher score; the other takes their next choice', () => {
  const world = twoOpenings();
  reweigh(world, 'Nell', weights(1000, 0, 0, 0, 0));
  reweigh(world, 'Yara', weights(1000, 0, 0, 0, 0));
  const well = buildingOf(world, 'well');
  const [nell, yara] = [named(world, 'Nell'), named(world, 'Yara')];
  const winner = (utility(world, nell, well) ?? 0) > (utility(world, yara, well) ?? 0) ? 'Nell' : 'Yara';
  chooseJobs(world, [nell.id, yara.id]);
  expect(jobOf(world, winner)).toBe('well');
  expect(jobOf(world, winner === 'Nell' ? 'Yara' : 'Nell')).toBe('hall');
});

test('a full building and an unreachable one are not offered', () => {
  const world = createVillage('aurel');
  reweigh(world, 'Nell', weights(1000, 0, 0, 0, 0));
  chooseJobs(world, [named(world, 'Nell').id]);
  expect(jobOf(world, 'Nell')).toBeNull();
  const cut = twoOpenings();
  cut.edges = [];
  chooseJobs(cut, [named(cut, 'Nell').id, named(cut, 'Yara').id]);
  expect([jobOf(cut, 'Nell'), jobOf(cut, 'Yara')]).toEqual([null, null]);
});

test('a new job starts today at the newcomer ramp, and is remembered as a choice', () => {
  const world = twoOpenings();
  world.tick = firstTickOfDay(gameDay(10));
  chooseJobs(world, [named(world, 'Nell').id]);
  const nell = named(world, 'Nell');
  expect(nell.workplaceId).not.toBeNull();
  expect([nell.hiredDay, nell.ramp, nell.lastChoiceTick]).toEqual([10, permille(600), world.tick]);
  expect(world.buildings.find((b) => b.id === nell.workplaceId)?.assignedIds).toContain(nell.id);
});

test('in the game, idle adults take an opening at the next dawn', () => {
  const world = twoOpenings();
  runUntil(world, [], tick(1), citizenRules);
  expect(buildingOf(world, 'well').assignedIds.length + buildingOf(world, 'hall').assignedIds.length).toBe(1 + 4);
});

test('at month close a worker moves for a better job when the gain beats the switching cost, and not otherwise', () => {
  const world = twoOpenings();
  // Nobody idle is left to take the openings at dawn.
  for (const name of ['Nell', 'Yara']) die(world, named(world, name).id);
  reweigh(world, 'Corin', weights(0, 0, 0, 0, 1000));
  reweigh(world, 'Joss', weights(400, 0, 0, 600, 0));
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  // Corin gains about 0.4 in the crew; for Joss the crew scores about 0.02 below the farm, before the switching cost.
  expect(jobOf(world, 'Corin')).toBe('hall');
  expect(jobOf(world, 'Joss')).toBe('farm');
  expect(named(world, 'Corin').lastChoiceTick).toBe(tick(firstTickOfDay(gameDay(30)) + 3));
});

// Phase 5 Task 11 revision R2, approved by the designer: the well's benefits equal the farm's, so an island's only well
// is no longer a job every farmer scores below their own.
test('the well scores as the farm does on every benefit', () => {
  expect(JOB_BENEFITS.well).toEqual(JOB_BENEFITS.farm);
  expect(JOB_BENEFITS.well).toEqual({ security: 800, income: 500, learning: 200, relationships: 500, creativity: 200 });
});

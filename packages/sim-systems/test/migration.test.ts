import { coins, firstTickOfDay, gameDay, milliunits, tick, units } from '@civilarium/contracts';
import type { Citizen, Tick, World } from '@civilarium/contracts';
import {
  balance, createVillage, freeBeds, HALL, idleAdults, livingCitizens, population, post, randomFraction, runUntil, seedKey,
  settleHousehold, streams,
} from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import {
  arrivalConditions, departureChance, DEPARTURE_DRAW, monthCoverage, resolveArrival, resolveDepartures, shortMonths,
} from '../migration.ts';
import { die } from '../death.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

/** The last tick of a day, when month close runs after settlement. */
const closeOf = (day: number): Tick => tick(firstTickOfDay(gameDay(day)) + 3);
const houses = (world: World) => world.buildings.filter((b) => b.type === 'house');
const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

/** Sets the hall's food to exactly `quantity` milliunits. */
function setFood(world: World, quantity: number): void {
  const now = balance(world, HALL, 'food');
  if (now === quantity) return;
  const [source, destination] = now < quantity ? ['external:fixture', HALL] as const : [HALL, 'external:fixture'] as const;
  post(world, { causeId: 'fixture', transfers: [{ source, destination, commodity: 'food', quantity: milliunits(Math.abs(quantity - now)) }] });
}

/** Records each day of the 30-day month ending on `lastDay` as `eaten` consumed and `missed` unmet, in milliunits. */
function month(world: World, lastDay: number, commodity: 'food' | 'water', eaten: number, missed: number): void {
  for (let day = lastDay - 29; day <= lastDay; day++) {
    world.tick = closeOf(day);
    post(world, { causeId: 'fixture', transfers: [{ source: 'external:fixture', destination: HALL, commodity, quantity: milliunits(eaten) }] });
    post(world, { causeId: 'daily-needs', transfers: [{ source: HALL, destination: 'external:consumed', commodity, quantity: milliunits(eaten) }] });
    if (missed > 0) world.shortages.push({ tick: world.tick, commodity, quantity: milliunits(missed) });
  }
}

/** Aurel at the close of day 30 with every arrival condition just met. */
function readyToArrive(): World {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  setFood(world, 30 * population(world) * 1000);
  return world;
}

test('M13 by hand: the founding village on day 30 meets all three conditions', () => {
  expect(arrivalConditions(readyToArrive())).toEqual({ beds: true, food: true, water: true });
});

test('beds: two free in one house let a household arrive; one free in each of two houses does not', () => {
  const two = readyToArrive();
  expect(resolveArrival(two)).toBe(true);
  expect(population(two)).toBe(22);
  const split = readyToArrive();
  // Three single newcomers fill house C and take one bed in D; then Kit, in C, dies. One bed is free in each.
  for (let n = 0; n < 3; n++) settleHousehold(split, { adults: 1, children: 0 });
  die(split, named(split, 'Kit').id);
  setFood(split, 30 * population(split) * 1000);
  expect(houses(split).map((h) => freeBeds(split, h))).toEqual([0, 0, 1, 1]);
  const settled = population(split);
  expect(arrivalConditions(split).beds).toBe(false);
  expect(resolveArrival(split)).toBe(false);
  expect(population(split)).toBe(settled);
});

test('food: exactly 30 days of food for the residents lets a household arrive; a thousandth less does not', () => {
  const enough = readyToArrive();
  expect(balance(enough, HALL, 'food')).toBe(units(600));
  expect(arrivalConditions(enough).food).toBe(true);
  const short = readyToArrive();
  setFood(short, units(600) - 1);
  expect(arrivalConditions(short).food).toBe(false);
  expect(resolveArrival(short)).toBe(false);
});

test('water: a shortage inside the last 30 days stops arrivals; one just before it does not', () => {
  const inside = readyToArrive();
  inside.shortages.push({ tick: closeOf(1), commodity: 'water', quantity: milliunits(1) });
  expect(arrivalConditions(inside).water).toBe(false);
  expect(resolveArrival(inside)).toBe(false);
  const before = createVillage('aurel');
  before.shortages.push({ tick: closeOf(30), commodity: 'water', quantity: milliunits(1) });
  before.tick = closeOf(60);
  setFood(before, 30 * population(before) * 1000);
  expect(arrivalConditions(before).water).toBe(true);
});

test('the newcomers bring 10 coins from outside, logged', () => {
  const world = readyToArrive();
  resolveArrival(world);
  const adult = world.citizens.at(-2);
  if (!adult) throw new Error('no newcomer');
  expect(balance(world, adult.walletId, 'coins')).toBe(coins(10));
  expect(world.ledger.at(-1)).toMatchObject({ source: 'external:arrivals', causeId: 'arrival-coins' });
});

test('coverage by hand: 27 of 30 eaten is 90% and not short; 26.9 is', () => {
  const world = createVillage('aurel');
  month(world, 30, 'food', 27_000, 3_000);
  month(world, 30, 'water', 30_000, 0);
  expect(monthCoverage(world, 30)).toBe(0.9);
  expect(shortMonths(world, 30)).toBe(0);
  const short = createVillage('aurel');
  month(short, 30, 'water', 26_900, 3_100);
  month(short, 30, 'food', 30_000, 0);
  expect(monthCoverage(short, 30)).toBeCloseTo(26.9 / 30, 12);
  expect(shortMonths(short, 30)).toBe(1);
});

test('the streak counts consecutive short months back from this one, and a good month ends it', () => {
  const world = createVillage('aurel');
  for (const [day, missed] of [[30, 20_000], [60, 0], [90, 20_000], [120, 20_000], [150, 20_000]] as const) {
    month(world, day, 'food', 4_000, missed);
  }
  expect([30, 60, 90, 120, 150].map((day) => shortMonths(world, day))).toEqual([1, 0, 1, 2, 3]);
});

test('departure chance is 0.05 per short month, capped at 0.30', () => {
  expect([0, 1, 2, 6, 7, 12].map(departureChance)).toEqual([0, 500, 1000, 3000, 3000, 3000]);
});

test('households depart exactly when their keyed draw is under the chance; they leave with their coins', () => {
  const world = createVillage('aurel');
  for (const day of [30, 60, 90, 120, 150, 180]) month(world, day, 'food', 4_000, 20_000);
  world.tick = closeOf(180);
  const leaving = world.households.filter((h) => randomFraction(seedKey(world.seed), streams.migration, world.tick, h.id, DEPARTURE_DRAW) < 0.3);
  expect(leaving.length).toBeGreaterThan(0);
  const members = new Set(leaving.flatMap((h) => h.memberIds));
  const carried = world.citizens.filter((c) => members.has(c.id)).reduce((sum, c) => sum + balance(world, c.walletId, 'coins'), 0);
  expect(carried).toBeGreaterThan(0);
  resolveDepartures(world);
  expect(world.citizens.filter((c) => c.status === 'departed').map((c) => c.id).sort((a, b) => a - b)).toEqual([...members].sort((a, b) => a - b));
  for (const c of world.citizens.filter((x) => members.has(x.id))) {
    expect([c.homeId, c.workplaceId, c.hiredDay]).toEqual([null, null, null]);
    expect(balance(world, c.walletId, 'coins')).toBe(0);
  }
  const departed = world.ledger.filter((e) => e.causeId === 'departure');
  expect(departed.every((e) => e.destination === 'external:departures' && e.commodity === 'coins')).toBe(true);
  expect(departed.reduce((sum, e) => sum + e.quantity, 0)).toBe(carried);
  expect(peopleProblems(world)).toEqual([]);
});

// Civilarium 1.1 Task 2 (decision 2): a departure records why: its run of short months, which staples were short in the
// last of them, and its run of low-trust months.
test('a departure records its run of short months, the staples short, and its run of low-trust months', () => {
  const world = createVillage('aurel');
  for (const day of [30, 60, 90, 120, 150, 180]) month(world, day, 'food', 4_000, 20_000);
  world.lowTrustMonths = 2;
  world.tick = closeOf(180);
  resolveDepartures(world);
  const left = world.events.filter((e) => e.kind === 'departure');
  expect(left.length).toBeGreaterThan(0);
  for (const e of left) expect(e.measurements).toEqual({ shortMonths: 6, staplesMonths: 6, food: 1, water: 0, trustMonths: 2 });
});

test('a departure driven by low trust alone records no short staple', () => {
  const world = createVillage('aurel');
  world.lowTrustMonths = 6;
  world.tick = closeOf(180);
  resolveDepartures(world);
  const left = world.events.filter((e) => e.kind === 'departure');
  expect(left.length).toBeGreaterThan(0);
  for (const e of left) expect(e.measurements).toEqual({ shortMonths: 6, staplesMonths: 0, food: 0, water: 0, trustMonths: 6 });
});

test('without short months nobody departs', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  resolveDepartures(world);
  expect(livingCitizens(world).length).toBe(20);
});

test('in the game, migration brings the passive village to 24 residents and five job seekers on day 60', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(61)), citizenRules);
  expect(population(world)).toBe(24);
  expect(idleAdults(world).length).toBe(5);
});

/** Each month of a game: residents before and after, and who was born, arrived, died or left in between. */
function balanceOfMonths(world: World, months: number): void {
  for (let m = 1; m <= months; m++) {
    const before = new Map(world.citizens.map((c) => [c.id, c.status]));
    const residents = population(world);
    runUntil(world, [], firstTickOfDay(gameDay(30 * m + 1)), citizenRules);
    const joined = world.citizens.filter((c) => !before.has(c.id));
    const born = joined.filter((c) => c.birthDay > 30 * (m - 1)).length;
    const arrived = joined.length - born;
    const left = (status: Citizen['status']) => world.citizens.filter((c) => before.get(c.id) === 'living' && c.status === status).length;
    expect(population(world) - residents).toBe(born + arrived - left('dead') - left('departed'));
  }
}

test('every month the change in residents is births + arrivals − deaths − departures', () => {
  balanceOfMonths(createVillage('aurel'), 36);
});

test('the same holds for a hungry village that loses households', () => {
  const world = createVillage('aurel');
  // The farm is gone, so its farmers are idle and the village runs out of food.
  const farm = world.buildings.find((b) => b.type === 'farm');
  world.buildings = world.buildings.filter((b) => b !== farm);
  world.citizens = world.citizens.map((c) => (c.workplaceId === farm?.id ? { ...c, workplaceId: null, hiredDay: null } : c));
  balanceOfMonths(world, 36);
  expect(world.citizens.some((c) => c.status === 'departed')).toBe(true);
  expect(peopleProblems(world)).toEqual([]);
});

import { ILLNESS } from '@civilarium/content';
import { dayOfTick, firstTickOfDay, gameDay, milliunits, tick } from '@civilarium/contracts';
import type { Citizen, CitizenId, Tick, World } from '@civilarium/contracts';
import { auditLedger, createVillage, isSick, livingCitizens, randomFraction, runUntil, seedKey, stateHash, streams } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { die } from '../death.ts';
import { DEATH_DRAW, endIllness, fallIll, illnessRisk, monthConditions, ONSET_DRAW } from '../illness.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

const PER = 10_000;
const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
/** The last tick of a day, when month close runs after settlement. */
const closeOf = (day: number): Tick => tick(firstTickOfDay(gameDay(day)) + 3);
const drawn = (world: World, at: Tick, subject: number, draw: number) => randomFraction(seedKey(world.seed), streams.illness, at, subject, draw);

test('M15 by hand: 0.01 a month, doubled while water is short, plus 0.02 while food is unmet', () => {
  expect(illnessRisk({ waterShort: false, foodUnmet: false })).toBe(100); // 0.01
  expect(illnessRisk({ waterShort: true, foodUnmet: false })).toBe(200); // 0.01 × 2
  expect(illnessRisk({ waterShort: false, foodUnmet: true })).toBe(300); // 0.01 + 0.02
  expect(illnessRisk({ waterShort: true, foodUnmet: true })).toBe(400); // 0.01 × 2 + 0.02
  expect(ILLNESS.deathChance).toBe(200); // 0.02
});

test('water is short and food unmet when the village recorded a shortage in the 30 days before month close', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(60);
  const short = (day: number, commodity: 'food' | 'water') => ({ tick: tick(firstTickOfDay(gameDay(day)) + 2), commodity, quantity: milliunits(1) });
  expect(monthConditions(world)).toEqual({ waterShort: false, foodUnmet: false });
  world.shortages = [short(30, 'water'), short(30, 'food')];
  expect(monthConditions(world)).toEqual({ waterShort: false, foodUnmet: false });
  world.shortages = [short(31, 'water')];
  expect(monthConditions(world)).toEqual({ waterShort: true, foodUnmet: false });
  world.shortages = [short(60, 'food')];
  expect(monthConditions(world)).toEqual({ waterShort: false, foodUnmet: true });
});

test('10,000 keyed draws fall ill and die at their stated rates, within four standard deviations', () => {
  const key = seedKey('aurel');
  const count = (at: Tick, draw: number, chance: number) => {
    let hits = 0;
    for (let subject = 1; subject <= 10_000; subject++) {
      if (randomFraction(key, streams.illness, at, subject, draw) < chance / PER) hits++;
    }
    return hits;
  };
  for (const [draw, chance] of [[ONSET_DRAW, 100], [ONSET_DRAW, 200], [ONSET_DRAW, 300], [ONSET_DRAW, 400], [DEATH_DRAW, 200]] as const) {
    const p = chance / PER;
    const expected = 10_000 * p;
    const tolerance = 4 * Math.sqrt(10_000 * p * (1 - p));
    expect(Math.abs(count(closeOf(30), draw, chance) - expected)).toBeLessThanOrEqual(tolerance);
  }
});

test('at month close exactly the residents whose keyed draw is under the risk fall ill, for the next ten days', () => {
  const world = createVillage('aurel');
  // Short of water and food, so 0.04, over enough months that someone falls ill.
  const ill: CitizenId[] = [];
  for (let day = 30; day <= 3600 && ill.length < 3; day += 30) {
    world.tick = closeOf(day);
    world.citizens = world.citizens.map((c) => ({ ...c, illnessUntil: null }));
    world.shortages = [{ tick: world.tick, commodity: 'water', quantity: milliunits(1) }, { tick: world.tick, commodity: 'food', quantity: milliunits(1) }];
    const expected = livingCitizens(world).filter((c) => drawn(world, world.tick, c.id, ONSET_DRAW) < 400 / PER).map((c) => c.id);
    fallIll(world);
    const sick = world.citizens.filter((c) => c.illnessUntil !== null);
    expect(sick.map((c) => c.id)).toEqual(expected);
    for (const c of sick) expect(c.illnessUntil).toBe(firstTickOfDay(gameDay(day + 1 + ILLNESS.days)));
    ill.push(...expected);
  }
  expect(ill.length).toBeGreaterThan(0);
});

test('someone already ill does not draw again, and the dead never do', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  const until = firstTickOfDay(gameDay(35));
  world.citizens = world.citizens.map((c) => ({ ...c, illnessUntil: until }));
  fallIll(world);
  expect(new Set(world.citizens.map((c) => c.illnessUntil))).toEqual(new Set([until]));
  const elara = named(world, 'Elara').id;
  die(world, elara);
  world.citizens = world.citizens.map((c) => ({ ...c, illnessUntil: null }));
  for (let day = 60; day <= 36_000; day += 30) {
    world.tick = closeOf(day);
    fallIll(world);
  }
  expect(named(world, 'Elara').illnessUntil).toBeNull();
});

test('an illness ends on its last dawn: recovered, or dead with chance 0.02 drawn for that tick', () => {
  const outcomes = new Set<string>();
  for (let day = 12; day <= 12 + 4 * 360 && outcomes.size < 2; day++) {
    const world = createVillage('aurel');
    const ends = firstTickOfDay(gameDay(day));
    world.tick = ends;
    const elara = named(world, 'Elara');
    world.citizens = world.citizens.map((c) => (c.id === elara.id ? { ...c, illnessUntil: ends } : c));
    endIllness(world);
    const after = named(world, 'Elara');
    const dies = drawn(world, ends, elara.id, DEATH_DRAW) < ILLNESS.deathChance / PER;
    expect(after.status).toBe(dies ? 'dead' : 'living');
    expect(after.illnessUntil).toBeNull();
    outcomes.add(after.status);
  }
  expect([...outcomes].sort()).toEqual(['dead', 'living']);
});

test('an illness that has not ended yet is left alone', () => {
  const world = createVillage('aurel');
  world.tick = firstTickOfDay(gameDay(5));
  world.citizens = world.citizens.map((c) => (c.name === 'Elara' ? { ...c, illnessUntil: firstTickOfDay(gameDay(9)) } : c));
  endIllness(world);
  expect(named(world, 'Elara').illnessUntil).toBe(firstTickOfDay(gameDay(9)));
});

test('the dead leave their home, job and household; family links stay', () => {
  const world = createVillage('aurel');
  const elara = named(world, 'Elara');
  die(world, elara.id);
  const after = named(world, 'Elara');
  expect([after.status, after.homeId, after.workplaceId, after.hiredDay]).toEqual(['dead', null, null, null]);
  expect(world.households.find((h) => h.id === elara.householdId)?.memberIds).not.toContain(elara.id);
  expect(world.buildings.some((b) => b.assignedIds.includes(elara.id))).toBe(false);
  expect(named(world, 'Mira').parentIds).toContain(elara.id);
  expect(peopleProblems(world)).toEqual([]);
});

test('three years of the game rules stay consistent and repeat to the same hash', () => {
  const run = () => {
    const world = createVillage('aurel');
    runUntil(world, [], firstTickOfDay(gameDay(1081)), citizenRules);
    return world;
  };
  const world = run();
  expect(peopleProblems(world)).toEqual([]);
  expect(auditLedger(world)).toEqual([]);
  expect(livingCitizens(world).every((c) => !isSick(c, world.tick) || c.illnessUntil !== null)).toBe(true);
  expect(stateHash(world)).toBe(stateHash(run()));
  expect(dayOfTick(world.tick)).toBe(1081);
});

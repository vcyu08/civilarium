import { BEDS_PER_HOUSE } from '@civilarium/content';
import { allocateId, DAYS_PER_MONTH, firstTickOfDay, gameDay, milliunits, tick } from '@civilarium/contracts';
import type { BuildingId, Citizen, HouseholdId, Tick, World } from '@civilarium/contracts';
import {
  createVillage, exp, freeBeds, HALL, livingCitizens, post, randomFraction, runUntil, seedKey, streams, villageRules,
} from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import {
  annualChange, BIRTH_DRAW, birthChances, carryingCapacity, crowdedBy, HAZARD_DRAW, monthlyChance, naturalRates, resolveBirths, resolveDeaths,
} from '../demography.ts';
import { die } from '../death.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const householdOf = (world: World, name: string): HouseholdId => named(world, name).householdId;
/** The last tick of a day, when month close runs after settlement. */
const closeOf = (day: number): Tick => tick(firstTickOfDay(gameDay(day)) + 3);
const houses = (world: World) => world.buildings.filter((b) => b.type === 'house');

test('the TDD example: r = 0.04, P = 20 and K = 24 expect +0.133 people a year', () => {
  expect(annualChange(20, 24)).toBeCloseTo(0.04 * 20 * (1 - 20 / 24), 12);
  expect(annualChange(20, 24)).toBeCloseTo(0.133, 3);
  // Births and deaths around the baseline hazard d = 0.015 give the same net change.
  const { birthIntensity, deathHazard } = naturalRates(20, 24);
  expect(deathHazard).toBe(0.015);
  expect(birthIntensity).toBeCloseTo(0.015 + 0.04 * (1 - 20 / 24), 12);
  expect((birthIntensity - deathHazard) * 20).toBeCloseTo(0.133, 3);
});

test('above capacity births slow and deaths rise: max(0, d + g) and max(d, −g)', () => {
  expect(naturalRates(30, 24).birthIntensity).toBeCloseTo(0.015 - 0.01, 12);
  expect(naturalRates(30, 24).deathHazard).toBe(0.015);
  expect(naturalRates(40, 20)).toEqual({ birthIntensity: 0, deathHazard: 0.04 });
});

test('zero capacity suspends births and keeps the baseline death hazard, without dividing by zero', () => {
  expect(naturalRates(20, 0)).toEqual({ birthIntensity: 0, deathHazard: 0.015 });
  expect(annualChange(20, 0)).toBe(0);
  expect(naturalRates(0, 24)).toEqual({ birthIntensity: 0.055, deathHazard: 0.015 });
});

test('an annual hazard becomes a monthly chance 1 − exp(−h/12)', () => {
  expect(monthlyChance(0.015)).toBe(1 - exp(-0.015 / 12));
  expect(monthlyChance(0)).toBe(0);
});

test('Aurel opens at K = min(24 food, 32 water, 24 beds) = 24', () => {
  expect(carryingCapacity(createVillage('aurel'))).toBe(24);
});

test('thirty days with no farmers bring K to zero, and month close then makes no births and no error', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  // The farm is gone, so its farmers are idle and no food is produced.
  world.buildings = world.buildings.filter((b) => b.id !== farm.id);
  world.citizens = world.citizens.map((c) => (c.workplaceId === farm.id ? { ...c, workplaceId: null, hiredDay: null } : c));
  runUntil(world, [], closeOf(DAYS_PER_MONTH), villageRules);
  expect(carryingCapacity(world)).toBe(0);
  expect([...birthChances(world, naturalRates(20, 0).birthIntensity).values()].every((p) => p === 0)).toBe(true);
  const before = world.citizens.length;
  expect(() => runUntil(world, [], tick(closeOf(DAYS_PER_MONTH) + 1), citizenRules)).not.toThrow();
  expect(world.citizens.filter((c) => c.birthDay === DAYS_PER_MONTH)).toEqual([]);
  expect(world.citizens.length).toBeGreaterThanOrEqual(before);
});

test('expected births are shared by free beds among households with an adult aged 16 to 45', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  const intensity = naturalRates(20, 24).birthIntensity;
  const chances = birthChances(world, intensity);
  const expected = 20 * monthlyChance(intensity);
  // Houses A and B are full. C has 2 free beds for Rafe's household and Nell's; D has 2 for Tobin's and Garrick's.
  const quarter = expected / 4;
  for (const name of ['Rafe', 'Nell', 'Tobin', 'Garrick']) expect(chances.get(householdOf(world, name))).toBeCloseTo(quarter, 15);
  for (const name of ['Elara', 'Hedda', 'Joss', 'Odo']) expect(chances.get(householdOf(world, name)) ?? 0).toBe(0);
  expect([...chances.values()].reduce((sum, p) => sum + p, 0)).toBeCloseTo(expected, 15);
});

test('a household whose adults are all over 45 is not eligible', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  // Hedda (58) and Bram (61) move into a new empty house, so beds are not what stops them.
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const tileId = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id))?.id;
  if (tileId === undefined) throw new Error('no free tile');
  world.buildings.push({ id, type: 'house', tileId, assignedIds: [], remainder: 0 });
  world.citizens = world.citizens.map((x) => (x.householdId === householdOf(world, 'Hedda') ? { ...x, homeId: id } : x));
  world.households = world.households.map((h) => (h.id === householdOf(world, 'Hedda') ? { ...h, dwellingId: id } : h));
  expect(birthChances(world, 0.05).get(householdOf(world, 'Hedda')) ?? 0).toBe(0);
});

test('a birth is drawn once per household for that tick, and the newborn joins the household in its house', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  const rafe = householdOf(world, 'Rafe');
  const draw = randomFraction(seedKey(world.seed), streams.demography, world.tick, rafe, BIRTH_DRAW);
  resolveBirths(world, new Map([[rafe, draw + 1e-9]]));
  const baby = world.citizens.at(-1);
  if (!baby) throw new Error('no baby');
  expect(baby.birthDay).toBe(30);
  expect(baby.householdId).toBe(rafe);
  expect(baby.homeId).toBe(named(world, 'Rafe').homeId);
  expect(baby.parentIds).toEqual([named(world, 'Ilse').id, named(world, 'Rafe').id]);
  expect([baby.workplaceId, baby.hiredDay, baby.status]).toEqual([null, null, 'living']);
  expect(world.households.find((h) => h.id === rafe)?.memberIds).toContain(baby.id);
  expect(peopleProblems(world)).toEqual([]);
  // A chance just under the draw gives no birth.
  const other = createVillage('aurel');
  other.tick = closeOf(30);
  resolveBirths(other, new Map([[rafe, draw]]));
  expect(other.citizens.length).toBe(20);
});

test("a child's parents are the household's adults aged 16 to 45, so Yara's child has her alone", () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  resolveBirths(world, new Map([[householdOf(world, 'Garrick'), 1]]));
  expect(world.citizens.at(-1)?.parentIds).toEqual([named(world, 'Yara').id]);
});

test('beds never go below zero: certain births fill each house only to its last bed', () => {
  const world = createVillage('aurel');
  for (let month = 1; month <= 12; month++) {
    world.tick = closeOf(30 * month);
    const chances = new Map(world.households.map((h) => [h.id, 1]));
    resolveBirths(world, chances);
    for (const house of houses(world)) expect(freeBeds(world, house)).toBeGreaterThanOrEqual(0);
  }
  expect(livingCitizens(world).length).toBe(4 * BEDS_PER_HOUSE);
  expect(peopleProblems(world)).toEqual([]);
});

test('residents die at month close exactly when their keyed draw is under the monthly chance', () => {
  const world = createVillage('aurel');
  world.tick = closeOf(30);
  const chance = 0.2;
  const dying = livingCitizens(world)
    .filter((c) => randomFraction(seedKey(world.seed), streams.demography, world.tick, c.id, HAZARD_DRAW) < chance).map((c) => c.id);
  resolveDeaths(world, chance);
  expect(world.citizens.filter((c) => c.status === 'dead').map((c) => c.id)).toEqual(dying);
  expect(dying.length).toBeGreaterThan(0);
  // Family links survive: a dead parent is still a parent.
  expect(world.citizens.find((c) => c.name === 'Mira')?.parentIds.length).toBe(2);
  expect(peopleProblems(world)).toEqual([]);
});

// Ten simulated years take under a second on the test Mac but passed Vitest's 5-second limit once on CI's runner
// (Phase 9 Task 12), so this test alone has 30 seconds.
test('ten years of the game rules keep every house within its beds and every record consistent', { timeout: 30_000 }, () => {
  const world = createVillage('aurel');
  for (let month = 1; month <= 120; month++) {
    runUntil(world, [], tick(closeOf(30 * month) + 1), citizenRules);
    for (const house of houses(world)) expect(freeBeds(world, house)).toBeGreaterThanOrEqual(0);
  }
  expect(peopleProblems(world)).toEqual([]);
});

// Civilarium 1.1 Task 2 (decision 2): a death records why it came, so the game can say it.

/** Aurel at the close of day 60, whose last 30 days delivered `food` and `water` a day to the hall. */
function supplied(food: number, water: number): World {
  const world = createVillage('aurel');
  world.tick = closeOf(60);
  for (const [commodity, perDay] of [['food', food], ['water', water]] as const) {
    // The ledger takes no zero quantity: no delivery at all is a supply of zero.
    if (perDay > 0) post(world, { causeId: 'building:1', transfers: [{ source: 'external:fixture', destination: HALL, commodity, quantity: milliunits(perDay * 30 * 1000) }] });
  }
  return world;
}

test('crowding: the death hazard rises above the baseline only when people exceed K by more than 37.5%, and K names its limit', () => {
  // 20 people. K = min(F, W, beds): with 12 food a day, −g = 0.04 × (20/12 − 1) ≈ 0.0267 > d = 0.015.
  expect(crowdedBy(supplied(12, 32))).toBe('food');
  expect(crowdedBy(supplied(24, 10))).toBe('water');
  // Two of the four houses gone: 12 beds.
  const housed = supplied(24, 32);
  housed.buildings = housed.buildings.filter((b) => b.type !== 'house' || b.id !== houses(housed)[0]?.id);
  housed.buildings = housed.buildings.filter((b) => b.type !== 'house' || b.id !== houses(housed)[0]?.id);
  expect(crowdedBy(housed)).toBe('beds');
  // 20 people with K = 15: −g = 0.04 × (20/15 − 1) ≈ 0.0133, under d, so the baseline holds and nothing is crowded.
  expect(crowdedBy(supplied(15, 32))).toBe(null);
  // K = 0 keeps the baseline (a known limit for 1.0), so it is not crowding either.
  expect(crowdedBy(supplied(0, 32))).toBe(null);
});

test('each death records its cause: crowding names the limit, the baseline is 0, illness is its own', () => {
  const world = supplied(12, 32);
  resolveDeaths(world, 1, crowdedBy(world));
  const deaths = world.events.filter((e) => e.kind === 'death');
  expect(deaths.length).toBe(20);
  expect(deaths.every((e) => e.measurements['crowded'] === 1 && e.measurements['illness'] === 0)).toBe(true);
  const plain = supplied(24, 32);
  resolveDeaths(plain, 1, crowdedBy(plain));
  expect(plain.events.filter((e) => e.kind === 'death').every((e) => e.measurements['crowded'] === 0)).toBe(true);
  const housed = supplied(24, 10);
  resolveDeaths(housed, 1, crowdedBy(housed));
  expect(housed.events.find((e) => e.kind === 'death')?.measurements['crowded']).toBe(2);
  const ill = createVillage('aurel');
  die(ill, named(ill, 'Elara').id, 'illness');
  expect(ill.events.find((e) => e.kind === 'death')?.measurements).toEqual({ illness: 1, crowded: 0 });
});

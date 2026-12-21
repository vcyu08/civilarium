import { expect, test } from 'vitest';
import { ARRIVAL_NAMES, FOUNDERS } from '@civilarium/content';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import {
  adults, auditLedger, balance, beds, createVillage, idleAdults, isAdult, livingCitizens, population, runUntil, villageRules,
} from '@civilarium/sim-core';
import { peopleProblems } from '../people.ts';

const byName = (world: World, name: string) => {
  const found = world.citizens[FOUNDERS.findIndex((f) => f.name === name)];
  if (!found) throw new Error(`no founder ${name}`);
  return found;
};
const typeOf = (world: World, buildingId: number | null) => world.buildings.find((b) => b.id === buildingId)?.type ?? null;
const houses = (world: World) => world.buildings.filter((b) => b.type === 'house');

test('the village opens with 14 adults and 6 children in 24 beds, every record sound', () => {
  const world = createVillage('aurel');
  expect([population(world), adults(world).length, beds(world)]).toEqual([20, 14, 24]);
  expect(world.households).toHaveLength(8);
  expect(peopleProblems(world)).toEqual([]);
});

test('11 adults are employed and 3 are looking for work', () => {
  const world = createVillage('aurel');
  const staff = Object.fromEntries(world.buildings.filter((b) => b.assignedIds.length > 0).map((b) => [b.type, b.assignedIds.length]));
  expect(staff).toEqual({ hall: 4, farm: 4, well: 1, lumberCamp: 2 });
  expect(idleAdults(world).map((c) => FOUNDERS[world.citizens.indexOf(c)]?.name)).toEqual(['Bram', 'Nell', 'Yara']);
  expect(['Elara', 'Corin', 'Joss', 'Odo'].map((n) => typeOf(world, byName(world, n).workplaceId))).toEqual(['farm', 'farm', 'farm', 'farm']);
  expect(['Lena', 'Rafe', 'Tobin', 'Garrick'].map((n) => typeOf(world, byName(world, n).workplaceId))).toEqual(['hall', 'hall', 'hall', 'hall']);
});

test('Elara farms at 1.3 and her partners at 0.9; every other skill is 1.0 and founders start at full ramp', () => {
  const world = createVillage('aurel');
  expect(['Elara', 'Corin', 'Joss', 'Odo'].map((n) => byName(world, n).skill.farming)).toEqual([1300, 900, 900, 900]);
  const others = world.citizens.flatMap((c) => Object.entries(c.skill).filter(([trade]) => trade !== 'farming' || ![1300, 900].includes(c.skill.farming)));
  expect(new Set(others.map(([, value]) => value))).toEqual(new Set([1000]));
  expect(new Set(world.citizens.map((c) => [c.ramp, c.education].join()))).toEqual(new Set(['1000,0']));
});

test('households share the houses as approved: A and B full, C and D with two beds free', () => {
  const world = createVillage('aurel');
  expect(houses(world).map((h) => livingCitizens(world).filter((c) => c.homeId === h.id).length)).toEqual([6, 6, 4, 4]);
  for (const household of world.households) {
    expect(household.memberIds.every((m) => world.citizens.find((c) => c.id === m)?.homeId === household.dwellingId)).toBe(true);
  }
  expect(byName(world, 'Mira').parentIds).toEqual([byName(world, 'Elara').id, byName(world, 'Corin').id]);
});

test('children come of age at 16, on the approved days', () => {
  const world = createVillage('aurel');
  for (const [name, day] of [['Sella', 200], ['Mira', 450], ['Kit', 980], ['Tam', 2200]] as const) {
    const child = byName(world, name);
    expect([isAdult(child, gameDay(day - 1)), isAdult(child, gameDay(day))]).toEqual([false, true]);
  }
});

test('each adult founder holds 10 coins of their own, and the hall keeps its 200', () => {
  const world = createVillage('aurel');
  const wallets = world.citizens.map((c) => balance(world, c.walletId, 'coins'));
  expect(wallets.filter((coins) => coins === 1000)).toHaveLength(14);
  expect(wallets.filter((coins) => coins === 0)).toHaveLength(6);
  expect(balance(world, 'store:hall', 'coins')).toBe(20_000);
  expect(world.ledger.filter((e) => e.source === 'external:founders').reduce((sum, e) => sum + e.quantity, 0)).toBe(14_000);
  expect(auditLedger(world)).toEqual([]);
});

test('the fixed arrivals of days 30 and 60 move into houses C and D, and the adult brings 10 coins', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(31)), villageRules);
  expect(population(world)).toBe(22);
  runUntil(world, [], firstTickOfDay(gameDay(61)), villageRules);
  expect([population(world), world.households.length]).toEqual([24, 10]);
  expect(houses(world).map((h) => livingCitizens(world).filter((c) => c.homeId === h.id).length)).toEqual([6, 6, 6, 6]);
  expect(world.ledger.filter((e) => e.source === 'external:arrivals').map((e) => e.quantity)).toEqual([1000, 1000]);
  expect(peopleProblems(world)).toEqual([]);
});

test('every citizen has a name: founders their approved one, newcomers the next from the list', () => {
  const world = createVillage('aurel');
  expect(world.citizens.map((c) => c.name)).toEqual(FOUNDERS.map((f) => f.name));
  runUntil(world, [], firstTickOfDay(gameDay(61)), villageRules);
  expect(world.citizens.slice(20).map((c) => c.name)).toEqual(ARRIVAL_NAMES.slice(0, 4));
  expect(peopleProblems({ ...world, citizens: world.citizens.map((c, i) => (i === 0 ? { ...c, name: ' ' } : c)) }))
    .toContain(`citizen ${world.citizens[0]?.id ?? 0} has no name`);
});

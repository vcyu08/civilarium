import { recipes } from '@civilarium/content';
import { allocateId, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, LifeEvent, World } from '@civilarium/contracts';
import { addEdge, createVillage, dailyOutput, laborAt, runUntil, shiftsAt, tileIdAt, tilePair } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { die } from '../death.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const at = (q: number, r: number) => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};

/** Aurel with a school just south of the well, where Yara teaches; Bram and Nell have left, so nobody idle refills a place. */
function scripted(): { world: World; school: Building; farm: Building } {
  const world = createVillage('aurel');
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const yara = named(world, 'Yara');
  const school: Building = { id, type: 'school', tileId: at(0, 2), assignedIds: [yara.id], remainder: 0 };
  world.buildings.push(school);
  world.citizens = world.citizens.map((c) => (c.id === yara.id ? { ...c, workplaceId: id, hiredDay: gameDay(1) } : c));
  for (const name of ['Bram', 'Nell']) die(world, named(world, name).id);
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  return { world, school, farm };
}

const farmPostedOn = (world: World, farm: Building, day: number) => world.ledger
  .filter((e) => e.causeId === `building:${farm.id}` && e.tick === firstTickOfDay(gameDay(day)) + 3)
  .reduce((sum, e) => sum + e.quantity, 0);

test("Elara's move to the school is recorded with her two strongest reasons", () => {
  const { world, school, farm } = scripted();
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  const elara = named(world, 'Elara');
  expect(elara.study?.schoolId).toBe(school.id);
  const move = world.events.find((e) => e.kind === 'job-change' && e.subjectIds[0] === elara.id);
  expect(move).toMatchObject({ location: school.id, measurements: { from: farm.id, to: school.id, study: 1 } });
  // Studying beats farming most on learning, 0.4 × (1 − 0.2), then on creativity, 0.25 × (0.6 − 0.2).
  expect(move?.terms).toEqual([{ term: 'learning', value: 320_000 }, { term: 'creativity', value: 100_000 }]);
});

test("the cost of Elara's move, Y(L) − Y(L without her), matches the food ledger for the next day", () => {
  const { world, farm } = scripted();
  runUntil(world, [], firstTickOfDay(gameDay(30)), citizenRules);
  // The farm's output had she stayed, for day 31 with the same remainder carried.
  const stay = (w: World) => {
    const f = w.buildings.find((b) => b.id === farm.id) ?? farm;
    return dailyOutput(recipes.farm, shiftsAt(w, f).length, gameDay(31), f.remainder, laborAt(w, f)).quantity;
  };
  runUntil(world, [], tick(firstTickOfDay(gameDay(30)) + 3), citizenRules);
  const withHer = stay(world);
  runUntil(world, [], firstTickOfDay(gameDay(32)), citizenRules);
  const move = world.events.find((e) => e.kind === 'job-change' && e.subjectIds[0] === named(world, 'Elara').id);
  const cost = move?.measurements['cost'] ?? 0;
  expect(cost).toBe(24_000 - 19_334);
  expect(farmPostedOn(world, farm, 31)).toBe(withHer - cost);
});

/** Each citizen's own events of one kind. */
const eventsOf = (world: World, kind: LifeEvent['kind'], c: Citizen) => world.events.filter((e) => e.kind === kind && e.subjectIds[0] === c.id);

function checkFacts(world: World): void {
  const founders = 20;
  for (const c of world.citizens.slice(founders)) {
    const arrivals = world.events.filter((e) => e.kind === 'arrival' && e.subjectIds.includes(c.id)).length;
    expect(eventsOf(world, 'birth', c).length + arrivals).toBe(1);
  }
  for (const c of world.citizens) {
    expect(eventsOf(world, 'death', c).length).toBe(c.status === 'dead' ? 1 : 0);
    expect(world.events.filter((e) => e.kind === 'departure' && e.subjectIds.includes(c.id)).length).toBe(c.status === 'departed' ? 1 : 0);
    expect(eventsOf(world, 'graduation', c).length).toBe(c.graduated.length);
  }
  for (const e of world.events.filter((x) => x.kind === 'birth')) {
    const baby = world.citizens.find((c) => c.id === e.subjectIds[0]);
    expect(e.subjectIds.slice(1)).toEqual(baby?.parentIds);
  }
  const ids = world.events.map((e) => e.id);
  expect(ids).toEqual([...ids].sort((a, b) => a - b));
  expect(peopleProblems(world)).toEqual([]);
}

test('three years with a school record every birth, arrival, death, departure and graduation, with subjects', () => {
  const { world } = scripted();
  runUntil(world, [], firstTickOfDay(gameDay(1081)), citizenRules);
  expect(world.events.some((e) => e.kind === 'graduation')).toBe(true);
  expect(world.events.some((e) => e.kind === 'arrival')).toBe(true);
  checkFacts(world);
});

test('a hungry village records its departures and deaths', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  world.buildings = world.buildings.filter((b) => b !== farm);
  world.citizens = world.citizens.map((c) => (c.workplaceId === farm?.id ? { ...c, workplaceId: null, hiredDay: null } : c));
  runUntil(world, [], firstTickOfDay(gameDay(1081)), citizenRules);
  expect(world.events.some((e) => e.kind === 'departure')).toBe(true);
  checkFacts(world);
});

test('a load rejects an event whose ID is already taken', () => {
  const { world } = scripted();
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  const [first] = world.events;
  if (!first) throw new Error('no events');
  world.events.push({ ...first });
  expect(peopleProblems(world)).toContain(`duplicate id ${first.id}`);
});

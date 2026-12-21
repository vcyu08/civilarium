import { expect, test } from 'vitest';
import { id, permille } from '@civilarium/contracts';
import type { BuildingId, CitizenId, World } from '@civilarium/contracts';
import { createWorld } from '@civilarium/sim-core';
import { peopleProblems } from '../people.ts';
import { citizen, family, MIRA } from './family.ts';

const first = (world: World) => world.citizens[0] ?? citizen(0, 0, 0 as BuildingId);
const with1 = (world: World, change: Partial<World['citizens'][number]>): World => {
  world.citizens[0] = { ...first(world), ...change };
  return world;
};
const buildingOf = (world: World, type: string) => world.buildings.find((b) => b.type === type)?.id ?? (0 as BuildingId);

test('a village with no people yet, and one with a housed family, have no problems', () => {
  expect(peopleProblems(createWorld('aurel'))).toEqual([]);
  expect(peopleProblems(family())).toEqual([]);
});

test('a duplicate ID is rejected, within citizens or against another kind of record', () => {
  const twins = family();
  twins.citizens.push({ ...first(twins) });
  expect(peopleProblems(twins)).toContain(`duplicate id ${first(twins).id}`);
  const clash = family();
  const houseId = buildingOf(clash, 'house');
  const household = clash.households[0];
  if (household) clash.households[0] = { ...household, id: houseId as never };
  expect(peopleProblems(clash)).toContain(`duplicate id ${houseId}`);
});

test('an ID at or past the next free ID is rejected, because it could be handed out again', () => {
  const world = family();
  world.nextId = first(world).id as never;
  expect(peopleProblems(world)).toContain(`id ${first(world).id} is not below nextId`);
});

test('a living citizen without a home, or with a home that is not a house, is rejected', () => {
  const who = first(family()).id;
  expect(peopleProblems(with1(family(), { homeId: null }))).toContain(`citizen ${who} has no home`);
  expect(peopleProblems(with1(family(), { homeId: id<BuildingId>(9999) }))).toContain(`citizen ${who} has no home`);
  const farm = family();
  expect(peopleProblems(with1(farm, { homeId: buildingOf(farm, 'farm') }))).toContain(`citizen ${who} has no home`);
});

test('a dead citizen keeps their household link but has no home and is no longer a member', () => {
  const world = family();
  const child = world.citizens[MIRA];
  const index = world.households.findIndex((h) => h.id === child?.householdId);
  const household = world.households[index];
  if (!child || !household) throw new Error('Elara has a daughter');
  world.citizens[MIRA] = { ...child, status: 'dead', homeId: null };
  world.households[index] = { ...household, memberIds: household.memberIds.filter((m) => m !== child.id) };
  expect(peopleProblems(world)).toEqual([]);
  world.households[index] = household;
  expect(peopleProblems(world)).toContain(`household ${household.id} lists citizen ${child.id}, who is not a living member`);
});

test('a worker listed in two buildings is rejected', () => {
  const world = family();
  const worker = first(world).id;
  const well = buildingOf(world, 'well');
  world.buildings = world.buildings.map((b) => (b.id === well ? { ...b, assignedIds: [worker] } : b));
  expect(peopleProblems(world)).toContain(`citizen ${worker} is listed in two buildings`);
});

test('a worker and their workplace must name each other', () => {
  const world = family();
  const worker = first(world).id;
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: [] }));
  expect(peopleProblems(world)).toContain(`citizen ${worker} works at building ${buildingOf(world, 'farm')}, which does not list them`);
  const idle = with1(family(), { workplaceId: null });
  expect(peopleProblems(idle)).toContain(`building ${buildingOf(idle, 'farm')} lists citizen ${worker}, who does not work there`);
});

test('broken household, parent and wallet references are rejected', () => {
  const who = first(family()).id;
  expect(peopleProblems(with1(family(), { householdId: id(9999) }))).toContain(`citizen ${who} has no household`);
  expect(peopleProblems(with1(family(), { parentIds: [id<CitizenId>(9999)] }))).toContain(`citizen ${who} has a missing parent`);
  expect(peopleProblems(with1(family(), { walletId: 'store:nowhere' }))).toContain(`citizen ${who} has no wallet`);
});

test('skill, ramp, education and weights outside their ranges are rejected', () => {
  const who = first(family()).id;
  const skill = { ...first(family()).skill, farming: permille(1600) };
  expect(peopleProblems(with1(family(), { skill }))).toContain(`citizen ${who} has skill outside 500 to 1500`);
  expect(peopleProblems(with1(family(), { ramp: permille(500) }))).toContain(`citizen ${who} has ramp outside 600 to 1000`);
  expect(peopleProblems(with1(family(), { education: 4 }))).toContain(`citizen ${who} has education outside 0 to 3`);
  const weights = { ...first(family()).weights, security: permille(300) };
  expect(peopleProblems(with1(family(), { weights }))).toContain(`citizen ${who} has weights that do not sum to 1000`);
});

test('citizens and households must be stored in ID order', () => {
  const world = family();
  world.citizens.reverse();
  expect(peopleProblems(world)).toContain('citizens are not in ID order');
});

test('M14: a worker without a hire day, or a hire day without a job, is rejected', () => {
  const who = first(family()).id;
  expect(peopleProblems(with1(family(), { hiredDay: null }))).toContain(`citizen ${who} has a job but no hire day`);
  const idle = family();
  const seeker = idle.citizens.find((c) => c.workplaceId === null);
  if (!seeker) throw new Error('no job seeker');
  idle.citizens = idle.citizens.map((c) => (c.id === seeker.id ? { ...c, hiredDay: 1 as never } : c));
  expect(peopleProblems(idle)).toContain(`citizen ${seeker.id} has a hire day but no job`);
});

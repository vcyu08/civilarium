import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay, permille } from '@civilarium/contracts';
import type { BuildingId, Citizen, TileId, World } from '@civilarium/contracts';
import { addEdge, createVillage, knownFromStart, runUntil, tilePair } from '@civilarium/sim-core';
import { chooseJobs, citizenRules, jobIncome, vacancies } from '../index.ts';

// Phase 3 Task 8: wages in job choice (decision 6). After Currency a job's income benefit is its expected daily
// wage after the hire over twice the median wage, capped at 1; before it, 0.5 everywhere.

/** Aurel after one payroll, with a clinic open beside the village and one farmer who cares only about pay. */
export function village(currency: boolean): { world: World; farmer: Citizen; clinic: BuildingId } {
  const world = createVillage('aurel');
  knownFromStart(world, currency ? ['tools', 'writing', 'currency'] : ['tools', 'writing']);
  runUntil(world, [], firstTickOfDay(gameDay(2)), citizenRules);
  const taken = new Set<TileId>(world.buildings.map((b) => b.tileId));
  const pair = world.buildings.flatMap((b) => (world.map.tiles[b.tileId - 1]?.neighbors ?? [])
    .flatMap((n) => (n !== null && !taken.has(n) && world.map.tiles[n - 1]?.terrain !== 'rock' ? [[b.tileId, n] as const] : [])))[0];
  if (!pair) throw new Error('no free cell');
  addEdge(world, tilePair(pair[0], pair[1]));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'clinic', tileId: pair[1], assignedIds: [], remainder: 0 });
  const farm = world.buildings.find((b) => b.type === 'farm');
  const chosen = world.citizens.find((c) => c.id === farm?.assignedIds[0]);
  if (!chosen) throw new Error('no farmer');
  // Poor at farming, so the farm pays them little; weighing pay alone, so nothing else decides.
  const farmer = { ...chosen, skill: { ...chosen.skill, farming: permille(100) }, weights: { security: 0, income: 1000, learning: 0, relationships: 0, creativity: 0 } } as Citizen;
  world.citizens = world.citizens.map((c) => (c.id === farmer.id ? farmer : c));
  return { world, farmer, clinic: id };
}

test('a job that pays more draws a worker who would otherwise stay, for income', () => {
  const before = village(false);
  chooseJobs(before.world, [before.farmer.id]);
  expect(before.world.citizens.find((c) => c.id === before.farmer.id)?.workplaceId).toBe(before.farmer.workplaceId);

  const after = village(true);
  const farm = after.world.buildings.find((b) => b.id === after.farmer.workplaceId);
  const clinic = after.world.buildings.find((b) => b.id === after.clinic);
  if (!farm || !clinic) throw new Error('no farm or clinic');
  // The clinic pays an average worker at full ramp; the farm pays this farmer a tenth of an average farmer.
  expect(jobIncome(after.world, after.farmer, clinic)).toBeGreaterThan(jobIncome(after.world, after.farmer, farm) + 80);
  chooseJobs(after.world, [after.farmer.id]);
  expect(after.world.citizens.find((c) => c.id === after.farmer.id)?.workplaceId).toBe(after.clinic);
  const moved = after.world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === after.farmer.id).at(-1);
  // The card's wording is checked in client/test/wages.test.ts.
  expect(moved?.terms[0]?.term).toBe('income');
});

test('before Currency every job scores income at 0.5', () => {
  const { world, farmer, clinic } = village(false);
  const building = world.buildings.find((b) => b.id === clinic);
  if (!building) throw new Error('no clinic');
  expect(jobIncome(world, farmer, building)).toBe(500);
});

test('the job board shows the wage after the hire, from the last payroll, once Currency is known', () => {
  const plain = village(false);
  expect(vacancies(plain.world).every((v) => v.wage === null)).toBe(true);
  const { world, clinic } = village(true);
  const open = vacancies(world).find((v) => v.building.id === clinic);
  expect(world.payroll.receipts).toBeGreaterThan(0);
  // An average worker's share of the last day's receipts, with their labor added: just under the median.
  expect(open?.wage).toBeGreaterThan(0);
  expect(open?.wage).toBeLessThanOrEqual(world.payroll.receipts);
});

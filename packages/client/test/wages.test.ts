import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay, permille } from '@civilarium/contracts';
import type { BuildingId, Citizen, TileId, World } from '@civilarium/contracts';
import { addEdge, createVillage, knownFromStart, runUntil, tilePair } from '@civilarium/sim-core';
import { chooseJobs, citizenRules } from '@civilarium/sim-systems';
import { choiceText } from '../citizen.ts';

// Phase 3 Task 8: the citizen card names income when better pay draws someone from their job. The same scenario as
// sim-systems/test/wages.test.ts, which a client test cannot import.

/** Aurel after one payroll, with a clinic open beside the village and one farmer who cares only about pay. */
function village(currency: boolean): { world: World; farmer: Citizen; clinic: BuildingId } {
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

test('the card says a worker left the farm for better pay', () => {
  const { world, farmer, clinic } = village(true);
  chooseJobs(world, [farmer.id]);
  const moved = world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === farmer.id).at(-1);
  expect(moved?.measurements['to']).toBe(clinic);
  expect(moved && choiceText(world, moved)).toContain('for better pay');
});

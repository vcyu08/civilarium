import { expect, test } from 'vitest';
import { allocateId } from '@civilarium/contracts';
import type { BuildingId, TileId } from '@civilarium/contracts';
import { clinicCovered, createVillage, livingCitizens } from '@civilarium/sim-core';
import { coveredRisk, illnessRisk } from '../index.ts';

// Phase 3 Task 5: a clinic covers 24 residents and halves their illness risk above the base 0.01 (TDD M15).

test('the clinic halves each case of risk above 0.01', () => {
  const cases = [
    { waterShort: false, foodUnmet: false }, { waterShort: true, foodUnmet: false },
    { waterShort: false, foodUnmet: true }, { waterShort: true, foodUnmet: true },
  ].map((c) => [illnessRisk(c), coveredRisk(illnessRisk(c))]);
  expect(cases).toEqual([[100, 100], [200, 150], [300, 200], [400, 250]]);
});

test('a staffed clinic covers the first 24 residents by ID; an empty one covers nobody', () => {
  const world = createVillage('aurel');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'clinic', tileId: 37 as TileId, assignedIds: [], remainder: 0 });
  expect(clinicCovered(world).size).toBe(0);
  const nurse = world.citizens.find((c) => c.name === 'Bram');
  if (!nurse) throw new Error('no Bram');
  world.buildings = world.buildings.map((b) => (b.id === id ? { ...b, assignedIds: [nurse.id] } : b));
  world.citizens = world.citizens.map((c) => (c.id === nurse.id ? { ...c, workplaceId: id } : c));
  const living = livingCitizens(world);
  expect([...clinicCovered(world)]).toEqual(living.slice(0, 24).map((c) => c.id));
  expect(living.length).toBeLessThanOrEqual(24);
});

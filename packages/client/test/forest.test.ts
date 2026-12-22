import { allocateId } from '@civilarium/contracts';
import type { BuildingId } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { floorText } from '../budget-panel.tsx';
import { describeTile } from '../describe.ts';

// Phase 5 Task 3: the forest controls say what they do now, and an unpermitted camp says why it is idle.

test('the floor names where camps stop and where the forest stands', () => {
  expect(floorText(40, 403_200)).toBe('The share of the forest kept from felling: camps stop at 200 of 500. The forest now stands at 403.2.');
  expect(floorText(0, 0)).toContain('camps stop at 0 of 500');
});

test('a camp beyond the permits says it is idle for want of one', () => {
  const world = createVillage('aurel');
  world.policy = { ...world.policy, extractionPermits: 1 };
  const camp = world.buildings.find((b) => b.type === 'lumberCamp');
  if (!camp) throw new Error('no camp');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const free = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id));
  if (!free) throw new Error('no free tile');
  world.buildings.push({ id, type: 'lumberCamp', tileId: free.id, assignedIds: [], remainder: 0 });
  expect(describeTile(world, free.id).lines).toContain('Idle: no extraction permit for this camp');
  expect(describeTile(world, camp.tileId).lines).not.toContain('Idle: no extraction permit for this camp');
});

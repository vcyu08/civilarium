import { expect, test } from 'vitest';
import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Command, World } from '@civilarium/contracts';
import { applyCommand, createVillage, GREYBOX_KNOWN, knownFromStart, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { greyboxStep } from '../greybox.ts';

// The greybox build (GDD section 08) queues one path and a school, so a passive player still sees Elara's move.

const send = (world: World, step: ReturnType<typeof greyboxStep>): void => {
  if (!step) throw new Error('no step');
  expect(applyCommand(world, { ...step, seq: world.lastSequence + 1, tick: world.tick } as Command, citizenRules).ok).toBe(true);
};

test('a path first, nothing while it is built, then the school; Elara moves at the first month close', () => {
  const world = createVillage('aurel');
  knownFromStart(world, GREYBOX_KNOWN);
  const path = greyboxStep(world);
  expect(path?.type).toBe('PlacePath');
  send(world, path);
  expect(greyboxStep(world)).toBeNull();
  let day = 1;
  while (world.queue.length > 0 && day < 30) runUntil(world, [], firstTickOfDay(gameDay((day += 1))), citizenRules);
  const school = greyboxStep(world);
  expect(school).toMatchObject({ type: 'PlaceBuilding', recipe: 'school' });
  send(world, school);
  expect(greyboxStep(world)).toBeNull();
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  expect(world.buildings.some((b) => b.type === 'school')).toBe(true);
  const elara = world.citizens.find((c) => c.name === 'Elara');
  const moved = world.events.find((e) => e.kind === 'job-change' && e.subjectIds[0] === elara?.id);
  expect(moved && dayOfTick(moved.tick)).toBe(30);
  expect(elara?.study?.trade).toBeDefined();
});

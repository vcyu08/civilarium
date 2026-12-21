import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { BuildingId } from '@civilarium/contracts';
import { addEdge, createVillage, KNOWLEDGE_POOL, runUntil, tileIdAt, tilePair } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 3 Task 3: the school makes 2 knowledge a day at full staffing, and each graduation adds 5.

test('the school makes 1 knowledge a day per teacher at work, 2 when full, and each graduation adds 5', () => {
  const world = createVillage('aurel');
  const at = (q: number, r: number) => tileIdAt(q, r) ?? (() => { throw new Error('ocean'); })();
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const yara = world.citizens.find((c) => c.name === 'Yara');
  world.buildings.push({ id, type: 'school', tileId: at(0, 2), assignedIds: yara ? [yara.id] : [], remainder: 0 });
  world.citizens = world.citizens.map((c) => (c.id === yara?.id ? { ...c, workplaceId: id, hiredDay: gameDay(1) } : c));
  runUntil(world, [], firstTickOfDay(gameDay(2)), citizenRules);
  // Bram, idle, took the second teaching place at dawn, so both are at work on day 1.
  expect(world.buildings.find((b) => b.id === id)?.assignedIds).toHaveLength(2);
  const fromSchool = world.ledger.filter((e) => e.causeId === `building:${id}` && e.commodity === 'knowledge');
  expect(fromSchool.map((e) => [e.destination, e.quantity])).toEqual([[KNOWLEDGE_POOL, 2000]]);
  runUntil(world, [], firstTickOfDay(gameDay(400)), citizenRules);
  const graduations = world.events.filter((e) => e.kind === 'graduation').length;
  expect(graduations).toBeGreaterThan(0);
  const fromGraduations = world.ledger.filter((e) => e.causeId.startsWith('graduation:'));
  expect(fromGraduations).toHaveLength(graduations);
  expect(fromGraduations.every((e) => e.quantity === 5000 && e.destination === KNOWLEDGE_POOL)).toBe(true);
});

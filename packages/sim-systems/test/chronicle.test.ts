import { allocateId, firstTickOfDay, gameDay, gameDay as day, tick, units } from '@civilarium/contracts';
import type { BuildingId, Citizen, Command, World } from '@civilarium/contracts';
import { addEdge, applyCommand, createVillage, runUntil, tileIdAt, tilePair } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { chronicle, recordExists } from '../chronicle.ts';
import { citizenRules } from '../rules.ts';

// Phase 4 Task 10, decisions 10 and 11: the chronicle is a view over the records, never stored text.

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

/** Aurel with a school south of the well and Nell teaching, as the school tests build it. */
function withSchool(): World {
  const world = createVillage('aurel');
  const at = (q: number, r: number) => {
    const found = tileIdAt(q, r);
    if (found === null) throw new Error('ocean');
    return found;
  };
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'school', tileId: at(0, 2), assignedIds: [], remainder: 0 });
  const nell = named(world, 'Nell');
  world.citizens = world.citizens.map((c) => (c.id === nell.id ? { ...c, workplaceId: id, hiredDay: day(1) } : c));
  world.buildings = world.buildings.map((b) => (b.id === id ? { ...b, assignedIds: [nell.id] } : b));
  return world;
}

test('Elara\'s move to the school reads as a job change, with the output the farm loses from her labor', () => {
  const world = withSchool();
  const elara = named(world, 'Elara');
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  const entry = chronicle(world).find((e) => e.kind === 'job-change' && e.subjectIds[0] === elara.id);
  expect(entry?.system).toBe('school');
  expect(entry?.record).toMatchObject({ kind: 'event' });
  expect(entry?.measurements['outputLost']).toBeGreaterThan(0);
});

test('every entry links to a record that exists: facts, discoveries and the first and last days of a shortage', () => {
  const world = withSchool();
  const send = (content: Record<string, unknown>) =>
    applyCommand(world, { ...content, seq: world.lastSequence + 1, tick: world.tick } as Command, citizenRules);
  expect(send({ type: 'SetPolicy', policy: 'ration', value: 80 })).toEqual({ ok: true });
  expect(send({ type: 'SetResearch', project: 'pottery' })).toEqual({ ok: true });
  runUntil(world, [], firstTickOfDay(gameDay(91)), citizenRules);
  // A run of water shortage on days 40 to 42.
  for (const d of [40, 41, 42]) world.shortages.push({ tick: tick(firstTickOfDay(gameDay(d)) + 3), commodity: 'water', quantity: units(1) });
  world.shortages.sort((a, b) => a.tick - b.tick);
  const entries = chronicle(world);
  expect(entries.length).toBeGreaterThan(0);
  for (const e of entries) expect([e.key, recordExists(world, e.record)]).toEqual([e.key, true]);
  const kinds = new Set(entries.map((e) => e.kind));
  for (const k of ['policy', 'job-change', 'arrival', 'shortage-began', 'shortage-ended']) expect([k, kinds.has(k as never)]).toEqual([k, true]);
  const water = entries.filter((e) => e.kind.startsWith('shortage') && e.measurements['water'] === 1).map((e) => e.day).sort((a, b) => a - b);
  expect(water).toEqual(expect.arrayContaining([40, 42]));
  // Newest first.
  expect(entries.map((e) => e.tick)).toEqual([...entries.map((e) => e.tick)].sort((a, b) => b - a));
});

test('filtering by system or by family keeps only those entries', () => {
  const world = withSchool();
  runUntil(world, [], firstTickOfDay(gameDay(61)), citizenRules);
  const all = chronicle(world);
  const people = chronicle(world, { system: 'people' });
  expect(people.length).toBeGreaterThan(0);
  expect(people.every((e) => e.system === 'people')).toBe(true);
  const elara = named(world, 'Elara');
  const family = chronicle(world, { householdId: elara.householdId });
  expect(family.length).toBeGreaterThan(0);
  expect(family.length).toBeLessThan(all.length);
  expect(family.every((e) => e.householdIds.includes(elara.householdId))).toBe(true);
});

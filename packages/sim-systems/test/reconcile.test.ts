import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { BuildingId, World } from '@civilarium/contracts';
import { addEdge, BEDS_PER_HOUSE, createVillage, population, runUntil, tileIdAt, tilePair } from '@civilarium/sim-core';
import { citizenRules, die, peopleProblems } from '../index.ts';

// Phase 2 exit checklist: births, arrivals, deaths, departures and beds reconcile every month for three years.

const at = (q: number, r: number) => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};

/** Aurel with a school and Yara teaching, so courses, graduations and job changes run too. */
function withSchool(): World {
  const world = createVillage('aurel');
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const yara = world.citizens.find((c) => c.name === 'Yara');
  world.buildings.push({ id, type: 'school', tileId: at(0, 2), assignedIds: yara ? [yara.id] : [], remainder: 0 });
  world.citizens = world.citizens.map((c) => (c.id === yara?.id ? { ...c, workplaceId: id, hiredDay: gameDay(1) } : c));
  return world;
}

/** Aurel without its farm: hunger, departures and deaths. */
function hungry(): World {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  world.buildings = world.buildings.filter((b) => b !== farm);
  world.citizens = world.citizens.map((c) => (c.workplaceId === farm?.id ? { ...c, workplaceId: null, hiredDay: null } : c));
  return world;
}

/** Aurel after a wave of deaths, with beds to spare: births and arrivals. */
function emptied(): World {
  const world = createVillage('aurel');
  for (const name of ['Bram', 'Nell', 'Odo', 'Sella']) {
    const c = world.citizens.find((x) => x.name === name);
    if (c) die(world, c.id);
  }
  return world;
}

test.each([
  ['with a school', withSchool, ['job-change', 'graduation']],
  ['hungry', hungry, ['departure']],
  ['emptied', emptied, ['arrival']],
  ['passive', () => createVillage('aurel'), ['arrival']],
] as const)(
  'every month for three years, %s: the headcount moves only by recorded births, arrivals, deaths and departures, within the beds',
  (_name, start, kinds) => {
    const world = start();
    const seen = new Set<string>();
    let people = population(world);
    let since = world.events.at(-1)?.id ?? 0;
    for (let month = 1; month <= 36; month += 1) {
      runUntil(world, [], firstTickOfDay(gameDay(30 * month + 1)), citizenRules);
      const fresh = world.events.filter((e) => e.id > since);
      const count = (kind: string) => fresh.filter((e) => e.kind === kind).reduce((n, e) => n + (kind === 'birth' ? 1 : e.subjectIds.length), 0);
      for (const e of fresh) seen.add(e.kind);
      expect(population(world), `month ${month}`).toBe(people + count('birth') + count('arrival') - count('death') - count('departure'));
      for (const house of world.buildings.filter((b) => b.type === 'house')) {
        const beds = world.citizens.filter((c) => c.status === 'living' && c.homeId === house.id).length;
        expect(beds, `house ${house.id} in month ${month}`).toBeLessThanOrEqual(BEDS_PER_HOUSE);
      }
      expect(world.citizens.filter((c) => c.status === 'living' && !world.buildings.some((b) => b.id === c.homeId && b.type === 'house'))).toEqual([]);
      expect(peopleProblems(world), `month ${month}`).toEqual([]);
      people = population(world);
      since = world.events.at(-1)?.id ?? since;
    }
    for (const kind of kinds) expect(seen, kind).toContain(kind);
  },
);

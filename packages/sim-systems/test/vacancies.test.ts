import { expect, test } from 'vitest';
import { allocateId, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { BuildingId, SetPlaces, World } from '@civilarium/contracts';
import { addEdge, applyCommand, createVillage, dryOutlook, runUntil, seatsAt, tileIdAt, tilePair } from '@civilarium/sim-core';
import { citizenRules, die, vacancies } from '../index.ts';

// Phase 2 Task 13: the job board, the places command (decision 9) and the day-331 warning.

const at = (q: number, r: number) => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};

/** Aurel with a dock on the east coast at (5, 0), which no path reaches yet. */
function withDock(): { world: World; dock: BuildingId } {
  const world = createVillage('aurel');
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'dock', tileId: at(5, 0), assignedIds: [], remainder: 0 });
  return { world, dock: id };
}
const pathToDock = (world: World): void => { for (let q = 1; q < 5; q += 1) addEdge(world, tilePair(at(q, 0), at(q + 1, 0))); };
const dockVacancy = (world: World, dock: BuildingId) => vacancies(world).find((v) => v.building.id === dock);

test('an unstaffed dock with no path says so, and that it wants fishing', () => {
  const { world, dock } = withDock();
  expect(dockVacancy(world, dock)).toMatchObject({ open: 3, trade: 'fishing', reason: { kind: 'no-route' } });
});

test('with a path, the idle adults would take it at dawn', () => {
  const { world, dock } = withDock();
  pathToDock(world);
  const reason = dockVacancy(world, dock)?.reason;
  expect(reason).toMatchObject({ kind: 'next-choice', when: 'dawn' });
});

test('when everyone would rather stay, the board names what holds the closest one', () => {
  const { world, dock } = withDock();
  pathToDock(world);
  for (const c of world.citizens.filter((x) => x.workplaceId === null)) die(world, c.id);
  const reason = dockVacancy(world, dock)?.reason;
  expect(reason?.kind).toBe('preferred');
  if (reason?.kind === 'preferred') {
    const held = world.citizens.find((c) => c.id === reason.citizen);
    expect(held?.workplaceId).not.toBeNull();
    expect(['switching', 'travel', 'security', 'income', 'learning', 'relationships', 'creativity']).toContain(reason.held);
  }
});

test('nobody free to choose is its own reason', () => {
  const { world, dock } = withDock();
  for (const c of world.citizens) die(world, c.id);
  expect(dockVacancy(world, dock)?.reason).toEqual({ kind: 'nobody' });
});

const setPlaces = (world: World, buildingId: BuildingId, places: number, seq = world.lastSequence + 1): SetPlaces => {
  const building = world.buildings.find((b) => b.id === buildingId);
  return { type: 'SetPlaces', seq, tick: world.tick, buildingId, places, tileRevision: world.tileRevisions[(building?.tileId ?? 1) - 1] ?? 0 };
};

test('offering two of the farm\'s four places lets the two latest hired go, and nobody refills them', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  const before = [...farm.assignedIds];
  world.citizens = world.citizens.map((c) => (c.id === before[0] ? { ...c, hiredDay: gameDay(5) } : c));
  expect(applyCommand(world, setPlaces(world, farm.id, 2), citizenRules)).toEqual({ ok: true });
  const after = world.buildings.find((b) => b.id === farm.id);
  expect(after?.places).toBe(2);
  expect(after && seatsAt(after)).toBe(2);
  // The latest hire goes first, then the highest ID among the rest.
  expect(after?.assignedIds).toEqual([before[1], before[2]]);
  expect(world.citizens.find((c) => c.id === before[0])?.workplaceId).toBeNull();
  runUntil(world, [], firstTickOfDay(gameDay(3)), citizenRules);
  expect(world.buildings.find((b) => b.id === farm.id)?.assignedIds).toHaveLength(2);
  expect(vacancies(world).some((v) => v.building.id === farm.id)).toBe(false);
});

test('the places command refuses more places than there are, and unknown buildings', () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  expect(applyCommand(world, setPlaces(world, farm.id, 5), citizenRules)).toEqual({ ok: false, reason: 'too-many-places' });
  expect(applyCommand(world, setPlaces(world, 999 as BuildingId, 1), citizenRules)).toEqual({ ok: false, reason: 'unknown-building' });
  expect(applyCommand(world, { ...setPlaces(world, farm.id, 1), tileRevision: 7 }, citizenRules)).toEqual({ ok: false, reason: 'stale-tile' });
});

test('a passive village is warned on day 331, and not the day before', () => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(firstTickOfDay(gameDay(330)) + 1), citizenRules);
  expect(dryOutlook(world)).toBeNull();
  runUntil(world, [], tick(firstTickOfDay(gameDay(331)) + 1), citizenRules);
  const outlook = dryOutlook(world);
  expect(outlook?.daysUntil).toBe(30);
  expect(outlook?.gap).toBeGreaterThan(0);
  runUntil(world, [], tick(firstTickOfDay(gameDay(361)) + 1), citizenRules);
  expect(dryOutlook(world)).toBeNull();
});

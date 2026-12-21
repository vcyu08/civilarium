import { expect, test } from 'vitest';
import { dayOfTick, firstTickOfDay, gameDay, id, tick, units } from '@civilarium/contracts';
import type { MoveProject, ProjectId, World } from '@civilarium/contracts';
import { HALL, RESERVED } from '../accounts.ts';
import { runUntil } from '../clock.ts';
import { stateHash } from '../hash.ts';
import { auditLedger, balance, post } from '../ledger.ts';
import { projectRevision } from '../projects.ts';
import { idleAdults } from '../people.ts';
import { createVillage, villageRules } from '../village.ts';
import { at, cancel, coast, inland, place, placed, send, village, depart, workersAt } from './building.ts';

const toDay = (world: World, day: number) => runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules);
const built = (world: World, type: string) => world.buildings.filter((b) => b.type === type).length;
const move = (world: World, queueId: ProjectId, before: ProjectId | null): MoveProject => {
  const project = world.queue.find((p) => p.id === queueId);
  return {
    type: 'MoveProject', seq: world.lastSequence + 1, tick: world.tick, queueId, before,
    targetRevision: project ? projectRevision(world, project) : 0,
  };
};
/** Runs until the building stands and returns how many full days that took. */
function daysToBuild(world: World, type: string): number {
  const before = built(world, type);
  const from = world.tick;
  while (built(world, type) === before) {
    runUntil(world, [], tick(world.tick + 1), villageRules);
    if (world.tick > from + 400) throw new Error(`${type} was never built`);
  }
  // Construction completes in the dawn tick, so the last tick run is the first of the next day.
  return (world.tick - 1 - from) / 4;
}

test('a scripted run builds a dock in 6 days with a full crew and 8 days with three workers', () => {
  for (const [crew, days] of [[4, 6], [3, 8]] as const) {
    const world = village();
    // The job seekers leave too, or they would take the open places at the hall.
    depart(world, [...workersAt(world, 'hall').slice(crew), ...idleAdults(world).map((c) => c.id)]);
    const log = [{ tick: tick(0), command: place(world, 'dock', coast) }];
    expect(runUntil(world, log, tick(0), villageRules)[0]?.outcome.ok).toBe(true);
    expect(daysToBuild(world, 'dock')).toBe(days);
    expect(world.queue).toEqual([]);
    const used = world.ledger.filter((e) => e.destination === 'external:construction');
    expect(used.map((e) => [dayOfTick(e.tick), e.source, e.commodity, e.quantity])).toEqual([
      [1, RESERVED, 'wood', 16_000], [1, RESERVED, 'stone', 4_000],
    ]);
    expect(auditLedger(world)).toEqual([]);
  }
});

test('every building takes its GDD section 03 build days', () => {
  const sites = { house: at(0, 2), farm: at(0, 2), well: at(0, 2), lumberCamp: at(-2, 0), quarry: at(1, 2), dock: coast } as const;
  for (const [type, days] of [['house', 3], ['farm', 5], ['well', 3], ['lumberCamp', 3], ['quarry', 4], ['dock', 6]] as const) {
    const world = village([at(0, 2), at(1, 2)]);
    if (type === 'lumberCamp') world.buildings = world.buildings.filter((b) => b.tileId !== sites.lumberCamp);
    placed(world, type, sites[type]);
    expect(daysToBuild(world, type), type).toBe(days);
  }
});

test('materials stay reserved until work starts at dawn', () => {
  const world = village();
  runUntil(world, [], tick(1), villageRules);
  placed(world, 'dock', coast);
  runUntil(world, [], tick(4), villageRules);
  expect(world.queue[0]?.state).toBe('queued');
  expect(balance(world, RESERVED, 'wood')).toBe(16_000);
  runUntil(world, [], tick(5), villageRules);
  expect(world.queue[0]?.state).toBe('active');
  expect(balance(world, RESERVED, 'wood')).toBe(0);
});

test('the crew takes one project at a time, first in first out', () => {
  const world = village();
  placed(world, 'dock', coast);
  placed(world, 'farm', inland);
  toDay(world, 4);
  expect(world.queue.map((p) => p.state)).toEqual(['active', 'queued']);
  expect(daysToBuild(world, 'dock')).toBe(3);
  expect(world.queue.map((p) => [p.type, p.state])).toEqual([['farm', 'active']]);
  expect(built(world, 'farm')).toBe(1);
  toDay(world, 12);
  expect(built(world, 'farm')).toBe(1);
  runUntil(world, [], tick(world.tick + 1), villageRules);
  expect(built(world, 'farm')).toBe(2);
});

test('a crew of nobody neither starts work nor uses materials', () => {
  const world = village();
  depart(world, [...workersAt(world, 'hall'), ...idleAdults(world).map((c) => c.id)]);
  placed(world, 'dock', coast);
  toDay(world, 20);
  expect(world.queue[0]?.state).toBe('queued');
  expect(balance(world, RESERVED, 'wood')).toBe(16_000);
});

test('cancelling active work lets the next project start at dawn', () => {
  const world = village();
  const dock = placed(world, 'dock', coast);
  placed(world, 'farm', inland);
  toDay(world, 3);
  expect(send(world, cancel(world, dock)).ok).toBe(true);
  expect(daysToBuild(world, 'farm')).toBe(5);
  expect(built(world, 'dock')).toBe(0);
});

test('queued projects can be reordered until work starts', () => {
  const world = village();
  const [a, b, c] = [placed(world, 'dock', coast), placed(world, 'farm', inland), placed(world, 'house', at(0, 3))];
  const order = () => world.queue.map((p) => p.id);
  const ledger = world.ledger.length;
  expect(send(world, move(world, c, a))).toEqual({ ok: true });
  expect(order()).toEqual([c, a, b]);
  expect(send(world, move(world, c, null)).ok).toBe(true);
  expect(order()).toEqual([a, b, c]);
  expect(send(world, move(world, b, b)).ok).toBe(true);
  expect(order()).toEqual([a, b, c]);
  expect(world.ledger.length).toBe(ledger);

  const late = move(world, a, null);
  runUntil(world, [], tick(1), villageRules);
  const refused = (command: MoveProject, reason: string) => {
    expect(send(world, { ...command, seq: world.lastSequence + 1 })).toEqual({ ok: false, reason });
    expect(order()).toEqual([a, b, c]);
  };
  refused(late, 'stale-tile');
  refused(move(world, a, null), 'already-started');
  refused(move(world, c, a), 'already-started');
  refused(move(world, id<ProjectId>(9999), null), 'unknown-project');
  refused(move(world, c, id<ProjectId>(9999)), 'unknown-project');
  expect(send(world, move(world, c, b)).ok).toBe(true);
  expect(order()).toEqual([a, c, b]);
});

test('idle adults fill a finished building, oldest first, and a staffed dock feeds the village', () => {
  const world = village();
  expect(idleAdults(world)).toHaveLength(3);
  placed(world, 'dock', coast);
  placed(world, 'farm', inland);
  toDay(world, 8);
  expect(workersAt(world, 'dock')).toHaveLength(3);
  expect(idleAdults(world)).toHaveLength(0);
  // Seven days of 24 - 20, and the dock's first day on day 7: a new crew at ramp 0.6, cut by a 120-minute commute.
  // Under M02 (Phase 3 decision 1) that is 15 × 0.6 × 0.875.
  expect(balance(world, HALL, 'food')).toBe(500_000 + 7 * 4_000 + 7_875);
  // The farm finds nobody until one adult arrives at the end of day 30.
  toDay(world, 31);
  expect(world.buildings.filter((b) => b.type === 'farm').map((b) => b.assignedIds.length)).toEqual([4, 0]);
  toDay(world, 32);
  expect(world.buildings.filter((b) => b.type === 'farm').map((b) => b.assignedIds.length)).toEqual([4, 1]);
});

test('idle adults gather driftwood while the hall holds under 20 wood', () => {
  const withWood = (wood: number) => {
    const world = createVillage('aurel');
    // Without the camp, its two loggers are idle too, which makes five.
    const loggers = workersAt(world, 'lumberCamp');
    world.buildings = world.buildings.filter((b) => b.type !== 'lumberCamp');
    world.citizens = world.citizens.map((c) => (loggers.includes(c.id) ? { ...c, workplaceId: null } : c));
    if (wood < 80) post(world, { causeId: 'test-loss', transfers: [{ source: HALL, destination: 'external:test', commodity: 'wood', quantity: units(80 - wood) }] });
    return world;
  };
  const low = withWood(17);
  toDay(low, 2);
  const entry = low.ledger.find((e) => e.causeId === 'driftwood');
  expect(entry).toMatchObject({ source: 'external:driftwood', destination: HALL, commodity: 'wood', quantity: 1_250 });
  toDay(low, 10);
  // 17, 18.25, 19.5, then 20.75 is enough.
  expect(balance(low, HALL, 'wood')).toBe(20_750);
  expect(auditLedger(low)).toEqual([]);

  const enough = withWood(20);
  toDay(enough, 10);
  expect(balance(enough, HALL, 'wood')).toBe(20_000);
  const busy = withWood(0);
  // Nine adults, all at work.
  depart(busy, idleAdults(busy).map((c) => c.id));
  toDay(busy, 10);
  expect(balance(busy, HALL, 'wood')).toBe(0);
});

test('replaying construction gives the same hash', () => {
  const run = () => {
    const world = village();
    runUntil(world, [{ tick: tick(6), command: place(world, 'dock', coast) }], firstTickOfDay(gameDay(60)), villageRules);
    expect(built(world, 'dock')).toBe(1);
    return stateHash(world);
  };
  expect(run()).toBe(run());
});

import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, id, tick } from '@civilarium/contracts';
import type { PlacePath, ProjectId, TileId, World } from '@civilarium/contracts';
import { HALL, RESERVED } from '../accounts.ts';
import { runUntil } from '../clock.ts';
import { commuteShare } from '../commute.ts';
import { pairKey, tilePair } from '../hex.ts';
import { settleHousehold } from '../people.ts';
import { auditLedger, balance } from '../ledger.ts';
import { routeBetween } from '../routes.ts';
import { createVillage, villageRules } from '../village.ts';
import { at, cancel, coast, place, placed, send, village } from './building.ts';

const toDay = (world: World, day: number) => runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules);
const path = (world: World, a: TileId, b: TileId, change: Partial<PlacePath> = {}): PlacePath => ({
  type: 'PlacePath', seq: world.lastSequence + 1, tick: world.tick, edge: [a, b],
  edgeRevision: world.edgeRevisions[pairKey(tilePair(a, b))] ?? 0, ...change,
});
function laid(world: World, a: TileId, b: TileId): ProjectId {
  const outcome = send(world, path(world, a, b));
  if (!outcome.ok || outcome.queueId === undefined) throw new Error(`not placed: ${JSON.stringify(outcome)}`);
  return outcome.queueId;
}
const used = (world: World) => world.ledger.filter((e) => e.destination === 'external:construction').map((e) => [e.commodity, e.quantity]);

test('a path costs 1 wood and a day; a bridge costs 6 wood and 2 stone over 3 days', () => {
  for (const [a, b, mode, days, cost] of [
    [at(0, 1), at(0, 2), 'path', 1, [['wood', 1_000]]],
    [at(0, -3), at(0, -2), 'bridge', 3, [['wood', 6_000], ['stone', 2_000]]],
  ] as const) {
    const world = createVillage('aurel');
    const before = world.edges.length;
    laid(world, a, b);
    toDay(world, 1 + days);
    expect(world.edges.length).toBe(before);
    runUntil(world, [], tick(world.tick + 1), villageRules);
    expect(world.edges.slice(before).map((e) => [e.mode, e.endpoints])).toEqual([[mode, tilePair(a, b)]]);
    expect(used(world)).toEqual(cost);
    expect(auditLedger(world)).toEqual([]);
  }
});

test('path refusals spend nothing', () => {
  const world = village();
  const refused = (command: PlacePath, reason: string) => {
    const before = structuredClone(world);
    expect(send(world, command)).toEqual({ ok: false, reason });
    expect({ ...world, revision: 0, lastSequence: 0 }).toEqual({ ...before, revision: 0, lastSequence: 0 });
  };
  refused(path(world, at(0, 0), at(0, 2)), 'unknown-edge');
  refused(path(world, at(0, 0), at(0, 0)), 'unknown-edge');
  refused(path(world, at(0, 5), id<TileId>(92)), 'unknown-edge');
  refused(path(world, at(0, 1), at(0, 0)), 'path-exists');
  refused(path(world, at(0, 2), at(1, 2), { edgeRevision: 5 }), 'stale-edge');
  const early = path(world, at(0, 2), at(1, 2));
  const queueId = laid(world, at(1, 2), at(0, 2));
  refused(path(world, at(0, 2), at(1, 2)), 'path-exists');
  send(world, cancel(world, queueId));
  refused({ ...early, seq: world.lastSequence + 1 }, 'stale-edge');
});

test('cancelling a path or bridge refunds it whole while queued and half, in whole units, once active', () => {
  const world = createVillage('aurel');
  const queued = laid(world, at(0, -3), at(0, -2));
  expect(balance(world, RESERVED, 'wood')).toBe(6_000);
  expect(send(world, cancel(world, queued)).ok).toBe(true);
  expect([balance(world, HALL, 'wood'), balance(world, HALL, 'stone')]).toEqual([80_000, 40_000]);

  const bridge = laid(world, at(0, -3), at(0, -2));
  const late = cancel(world, bridge);
  runUntil(world, [], tick(1), villageRules);
  expect(send(world, late)).toEqual({ ok: false, reason: 'stale-edge' });
  expect(send(world, cancel(world, bridge)).ok).toBe(true);
  expect([balance(world, HALL, 'wood'), balance(world, HALL, 'stone')]).toEqual([77_000, 39_000]);

  // Half of one wood rounds down to nothing, so this posts no refund at all.
  const single = laid(world, at(0, 1), at(0, 2));
  runUntil(world, [], tick(5), villageRules);
  const wood = balance(world, HALL, 'wood');
  expect(send(world, cancel(world, single)).ok).toBe(true);
  expect(balance(world, HALL, 'wood')).toBe(wood);
  expect(world.queue).toEqual([]);
  expect(auditLedger(world)).toEqual([]);
});

test('a player can lay a path to the coast and then place a dock there', () => {
  const world = createVillage('aurel');
  expect(send(world, place(world, 'dock', coast))).toEqual({ ok: false, reason: 'no-path-access' });
  for (const r of [1, 2, 3, 4]) laid(world, at(0, r), at(0, r + 1));
  toDay(world, 5);
  expect(send(world, place(world, 'dock', coast)).ok).toBe(false);
  runUntil(world, [], tick(world.tick + 1), villageRules);
  expect(send(world, place(world, 'dock', coast)).ok).toBe(true);
});

test('commute share follows M05 for round trips of 60, 120 and 200 minutes', () => {
  expect(commuteShare(0)).toBe(1);
  expect(commuteShare(60)).toBe(1);
  expect(commuteShare(120)).toBe(0.875);
  expect(commuteShare(200)).toBeCloseTo(340 / 480, 12);
  expect(commuteShare(540)).toBe(0);
  expect(commuteShare(900)).toBe(0);
});

test('a 120-minute commute cuts a new dock crew to 7.875 food and bends a farm along its labor curve', () => {
  const made = (type: 'dock' | 'farm', tileId: TileId) => {
    const world = village();
    settleHousehold(world, { adults: 1, children: 0 });
    placed(world, type, tileId);
    toDay(world, 12);
    const building = world.buildings.at(-1);
    return world.ledger.find((e) => e.causeId === `building:${building?.id ?? 0}`)?.quantity;
  };
  // The nearest house is 10 minutes from the hall and the coast 50 more, so the round trip is 120. The farm's four
  // workers are new to it, at the M14 ramp of 0.6, and so are the dock's. Under M02 the dock's β is 1 (Phase 3
  // decision 1): 15 × 0.6 × 0.875.
  expect(made('dock', coast)).toBe(7_875);
  expect(made('farm', at(0, 5))).toBe(Math.floor(24_000 * (0.6 * 0.875) ** 0.55));
});

test('a building that no house can reach makes nothing', () => {
  const world = createVillage('aurel');
  world.buildings = world.buildings.filter((b) => b.type !== 'house');
  toDay(world, 2);
  expect(world.ledger.some((e) => e.causeId.startsWith('building:'))).toBe(false);
  expect(routeBetween(world, at(0, 0), at(1, 0))).not.toBeNull();
});

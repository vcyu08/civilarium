import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Command, Sequenced } from '@civilarium/contracts';
import { createVillage, knownFromStart, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import type { Request, Response } from '../messages.ts';
import { at, connect, worldOf } from './connect.ts';

const types = (seen: readonly Response[]) => seen.map((r) => r.type);

test('Init answers Ready and the full state, paused at day 1', () => {
  const { link, seen, run } = connect();
  expect(types(seen)).toEqual(['Ready', 'FullState']);
  expect(stateHash(worldOf(link))).toBe(stateHash(createVillage('aurel')));
  run(5_000);
  expect(worldOf(link).tick).toBe(0);
  expect(seen).toHaveLength(2);
});

test('deltas keep the UI copy equal to the worker, with matching hashes at every 30-day checkpoint', () => {
  const { session, link, seen, run } = connect();
  link.setSpeed(20);
  const hashes: number[] = [];
  for (let i = 0; i < 400; i += 1) {
    const from = seen.length;
    run(16);
    expect(worldOf(link).revision).toBe(session.world?.revision);
    for (const packet of seen.slice(from)) {
      if (packet.type !== 'Delta' || packet.hash === undefined) continue;
      hashes.push(worldOf(link).tick);
      // A checkpoint ends its own delta, but later ticks of the same frame may already have followed it.
      if (packet === seen.at(-1)) expect(stateHash(worldOf(link))).toBe(packet.hash);
    }
  }
  expect(hashes.length).toBe(Math.floor(worldOf(link).tick / 120));
  expect(stateHash(worldOf(link))).toBe(stateHash(session.world));
});

test('a delta carries only what changed and new ledger entries', () => {
  const { link, seen, run } = connect();
  link.setSpeed(1);
  run(256);
  const delta = seen.at(-1);
  if (delta?.type !== 'Delta') throw new Error('expected a delta');
  expect(Object.keys(delta.changes).sort()).toEqual(['revision', 'tick']);
  expect(delta.appended.ledger).toEqual([]);
  run(1_000);
  const total = seen.reduce((sum, p) => sum + (p.type === 'Delta' ? p.appended.ledger.length : 0), 0);
  expect(total).toBe(worldOf(link).ledger.length - createVillage('aurel').ledger.length);
});

test('a missed delta makes the UI ask for the full state, and it ignores deltas until that comes', () => {
  const { session, link, seen, dropped, run } = connect();
  link.setSpeed(5);
  run(100);
  dropped.next = true;
  run(200);
  expect(types(seen).filter((t) => t === 'FullState')).toHaveLength(2);
  run(1_000);
  expect(stateHash(worldOf(link))).toBe(stateHash(session.world));
});

test('an accepted command is acknowledged with its tick and queue ID, even while paused', () => {
  const { link, seen } = connect();
  const seq = link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
  const ack = seen.at(-1);
  expect(ack).toMatchObject({ type: 'Ack', seq, tick: 0, queueId: worldOf(link).queue[0]?.id });
  expect(ack?.revision).toBe(worldOf(link).revision);
});

test('a refused command is rejected with its reason and the current revision', () => {
  const { link, seen } = connect();
  const seq = link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  expect(seen.at(-1)).toMatchObject({ type: 'Reject', seq, tick: 0, reason: 'no-path-access', revision: worldOf(link).revision });
  expect(worldOf(link).ledger).toHaveLength(createVillage('aurel').ledger.length);
});

test('the log records the tick each command was really applied at, and replaying it gives the same hash', () => {
  const { session, link, run } = connect();
  link.setSpeed(20);
  for (const r of [1, 2, 3, 4]) {
    run(333);
    link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
  }
  link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  run(3_000);
  link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  run(2_000);
  expect(session.log).toHaveLength(6);
  expect(session.log.map((e) => e.tick > 0)).toEqual(Array(6).fill(true));
  const replayed = createVillage('aurel');
  runUntil(replayed, session.log, worldOf(link).tick, citizenRules);
  expect(replayed.buildings.some((b) => b.type === 'dock')).toBe(true);
  expect(stateHash(replayed)).toBe(stateHash(worldOf(link)));
});

test('speed does not change the result', () => {
  const end = firstTickOfDay(gameDay(20));
  const hashes = ([1, 5, 20] as const).map((speed) => {
    const { session, link, run } = connect();
    link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
    link.setSpeed(speed);
    run(20_000 / speed - 1_000 / speed);
    link.pause();
    const replayed = createVillage('aurel');
    runUntil(replayed, session.log, tick(Math.max(end, worldOf(link).tick)), citizenRules);
    const live = structuredClone(worldOf(link));
    runUntil(live, [], replayed.tick, citizenRules);
    expect(stateHash(live)).toBe(stateHash(replayed));
    return session.world && session.world.tick <= end ? stateHash(live) : 'ran past the end';
  });
  expect(new Set(hashes).size).toBe(1);
});

test('with citizens: 1x, 5x and 20x give the same island through two month closes and their arrivals', () => {
  const end = firstTickOfDay(gameDay(62));
  const hashes = ([1, 5, 20] as const).map((speed) => {
    const { session, link, run } = connect();
    link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
    link.setSpeed(speed);
    run(62_000 / speed - 1_000 / speed);
    link.pause();
    const replayed = createVillage('aurel');
    runUntil(replayed, session.log, tick(Math.max(end, worldOf(link).tick)), citizenRules);
    const live = structuredClone(worldOf(link));
    runUntil(live, [], replayed.tick, citizenRules);
    expect(stateHash(live)).toBe(stateHash(replayed));
    expect(live.events.some((e) => e.kind === 'arrival')).toBe(true);
    return stateHash(live);
  });
  expect(new Set(hashes).size).toBe(1);
});

// Phase 3 exit checklist: replays with money. The island starts with Currency known in the session and in its replay
// alike, so wages, food sales and the reserve policy all run; the hash must not depend on the speed.
const MONEY_KNOWN = ['tools', 'writing', 'currency'] as const;

test('with money: 1x, 5x and 20x give the same island, wages and food sales through two month closes', () => {
  const end = firstTickOfDay(gameDay(62));
  const hashes = ([1, 5, 20] as const).map((speed) => {
    const { session, link, run } = connect();
    run(16);
    link.pause();
    const start = session.world;
    if (!start || start.tick !== 0) throw new Error('the session should still be at tick 0');
    knownFromStart(start, MONEY_KNOWN);
    link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
    link.queue({ type: 'SetPolicy', policy: 'foodReserve', value: 30 });
    link.setSpeed(speed);
    run(62_000 / speed - 1_000 / speed);
    link.pause();
    const live = structuredClone(session.world);
    if (!live) throw new Error('no world');
    const replayed = createVillage('aurel');
    knownFromStart(replayed, MONEY_KNOWN);
    runUntil(replayed, session.log, tick(Math.max(end, live.tick)), citizenRules);
    runUntil(live, [], replayed.tick, citizenRules);
    expect(stateHash(live)).toBe(stateHash(replayed));
    expect(live.ledger.some((e) => e.causeId === 'wages')).toBe(true);
    expect(live.ledger.some((e) => e.causeId.startsWith('food-sale:'))).toBe(true);
    expect(live.policy.foodReserveDays).toBe(30);
    return stateHash(live);
  });
  expect(new Set(hashes).size).toBe(1);
});

// Phase 4 Task 5: all eight controls of GDD section 04 set through the session and replayed from its log.
test('the eight policies are set from the next dawn and replay from the log to the same island', () => {
  const { session, link, run } = connect();
  run(16);
  link.pause();
  const start = session.world;
  if (!start || start.tick !== 0) throw new Error('the session should still be at tick 0');
  const known = ['tools', 'writing', 'currency', 'ledgers', 'forestry'] as const;
  knownFromStart(start, known);
  const eight = [
    ['foodReserve', 30], ['ration', 80], ['forestFloor', 40], ['immigration', 0],
    ['tuitionGrant', 5], ['marketFee', 0], ['incomeTax', 20], ['extractionPermits', 1],
  ] as const;
  for (const [policy, value] of eight) link.queue({ type: 'SetPolicy', policy, value });
  link.setSpeed(20);
  run(3_000);
  link.pause();
  const live = structuredClone(session.world);
  if (!live) throw new Error('no world');
  expect(live.policy).toEqual({
    foodReserveDays: 30, rationPercent: 80, forestFloorPercent: 40, immigration: 0,
    tuitionGrant: 5, marketFeePercent: 0, incomeTaxPercent: 20, extractionPermits: 1,
  });
  const replayed = createVillage('aurel');
  knownFromStart(replayed, known);
  runUntil(replayed, session.log, live.tick, citizenRules);
  expect(stateHash(replayed)).toBe(stateHash(live));
  expect(session.log.filter((c) => c.command.type === 'SetPolicy').length).toBe(8);
});

test('Pause stops the clock, and the next speed carries on from there', () => {
  const { link, run } = connect();
  link.setSpeed(20);
  run(160);
  link.pause();
  const stopped = worldOf(link).tick;
  expect(stopped).toBeGreaterThan(0);
  run(5_000);
  expect(worldOf(link).tick).toBe(stopped);
  link.setSpeed(20);
  run(160);
  expect(worldOf(link).tick).toBeGreaterThan(stopped);
  expect(worldOf(link).tick).toBeLessThan(stopped + 20);
});

test('malformed packets are faults that change nothing', () => {
  const { session, link, seen, raw } = connect();
  const before = stateHash(session.world);
  const base = { sessionId: 's1', revision: 0 };
  const place = { type: 'PlaceBuilding', seq: 1, tick: 0, tileId: 1, tileRevision: 0, recipe: 'dock' };
  for (const bad of [
    null, 'Pause', {}, { ...base, type: 'Dance' }, { type: 'Pause' }, { ...base, type: 'SetSpeed', speed: 3 },
    { ...base, type: 'Pause', revision: 0.5 }, { ...base, type: 'Init', seed: 4 }, { ...base, type: 'Queue' },
    { ...base, type: 'Restore' }, { ...base, type: 'Restore', replay: true, tick: -4 },
    ...[{ seq: 0 }, { seq: 1.5 }, { tick: -1 }, { tileId: '1' }, { tileRevision: NaN }, { recipe: 7 }, { type: 'Cheat' },
      { type: 'PlacePath', edge: [1], edgeRevision: 0 }, { type: 'CancelProject', queueId: 1 },
      { type: 'MoveProject', queueId: 1, targetRevision: 0 },
    ].map((change) => ({ ...base, type: 'Queue', command: { ...place, ...change } })),
  ]) {
    const count = seen.length;
    raw(bad);
    expect(types(seen.slice(count)), JSON.stringify(bad)).toEqual(['Fault']);
  }
  expect(stateHash(session.world)).toBe(before);
  link.setSpeed(1);
  expect(link.fault).toBeNull();
});

test('packets from another session are ignored on both sides', () => {
  const { link, seen, raw, run } = connect();
  const stray: Request = { type: 'SetSpeed', sessionId: 'old', revision: 0, speed: 20 };
  raw(stray);
  run(1_000);
  expect(worldOf(link).tick).toBe(0);
  const full = seen.find((p) => p.type === 'FullState');
  if (!full) throw new Error('no full state');
  link.receive({ ...full, sessionId: 'old', world: { ...full.world, tick: tick(99) } });
  expect(worldOf(link).tick).toBe(0);
});

test('an engine failure stops the clock and is reported, instead of running on from a broken state', () => {
  const { session, link, seen, run } = connect();
  if (session.world) session.world.accounts = {};
  link.setSpeed(20);
  run(1_000);
  const faults = seen.filter((p) => p.type === 'Fault');
  expect(faults).toHaveLength(1);
  expect(link.fault).toContain('not open');
  link.init('aurel');
  expect(link.fault).toBeNull();
  expect(worldOf(link).tick).toBe(0);
});

test('commands are numbered by the link, so they never repeat', () => {
  const { link } = connect();
  const place: Omit<Extract<Command, { type: 'PlacePath' }>, keyof Sequenced | 'tick'> =
    { type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 };
  expect([link.queue(place), link.queue(place), link.queue(place)]).toEqual([1, 2, 3]);
});

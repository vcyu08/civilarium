import { expect, test } from 'vitest';
import { stateHash } from '@civilarium/sim-core';
import type { SimLink } from '../messages.ts';
import { MemoryShelf } from '../shelf.ts';
import { at, connect, worldOf } from './connect.ts';

const layPath = (link: SimLink, r: number) => link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });

/** Day 1: a path. Day 31: a checkpoint. Day 36: another path. Ends on day 41. */
async function played() {
  const game = connect();
  game.link.setSpeed(20);
  game.run(64);
  layPath(game.link, 1);
  game.runToTick(140);
  layPath(game.link, 2);
  game.link.setSpeed(20);
  game.runToTick(160);
  await game.session.settled();
  return game;
}

test('Restore goes back to the last checkpoint, paused, without the later commands', async () => {
  const { session, link, seen, run } = await played();
  link.restore();
  await session.settled();
  expect(worldOf(link).tick).toBe(120);
  expect(seen.at(-1)).toMatchObject({ type: 'FullState', hash: stateHash(worldOf(link)) });
  run(500);
  expect(worldOf(link).tick).toBe(120);
  link.setSpeed(20);
  run(1_000);
  expect(worldOf(link).edges.length).toBe(7 + 1);
  expect(session.log).toHaveLength(1);
});

test('a replay applies the later commands at their recorded ticks', async () => {
  const { shelf, link: first } = await played();
  const { session, link, runToTick } = connect({ seed: null, shelf });
  link.restore({ replay: true });
  await session.settled();
  expect(worldOf(link).tick).toBe(120);
  link.setSpeed(20);
  runToTick(worldOf(first).tick);
  expect(session.log).toHaveLength(2);
  expect(stateHash(worldOf(link))).toBe(stateHash(worldOf(first)));
});

test('commands given before the first checkpoint can be replayed from day 1', async () => {
  const shelf = new MemoryShelf();
  const first = connect({ shelf });
  first.link.setSpeed(20);
  first.run(160);
  layPath(first.link, 1);
  await first.session.settled();
  const again = connect({ seed: null, shelf });
  again.link.restore({ replay: true });
  await again.session.settled();
  expect(worldOf(again.link).tick).toBe(0);
  again.link.setSpeed(20);
  again.runToTick(worldOf(first.link).tick);
  expect(stateHash(worldOf(again.link))).toBe(stateHash(worldOf(first.link)));
});

// Phase 6 decision 1: the first new command after going back forks. The old future stays on its branch.
test('a new command during a replay forks; the fork plays without the old log, and main keeps it', async () => {
  const { shelf } = await played();
  const mainLog = JSON.stringify((await shelf.read()).commands);
  const second = connect({ seed: null, shelf });
  second.link.restore({ replay: true });
  await second.session.settled();
  layPath(second.link, 3);
  second.link.setSpeed(20);
  second.runToTick(170);
  await second.session.settled();
  expect(second.session.log.map((e) => e.tick)).toEqual([expect.any(Number), 120]);
  expect(worldOf(second.link).branchId).toBe('b2');
  expect(JSON.stringify((await shelf.read('main')).commands)).toBe(mainLog);
  const third = connect({ seed: null, shelf });
  third.link.restore({ replay: true });
  await third.session.settled();
  third.link.setSpeed(20);
  third.runToTick(worldOf(second.link).tick);
  expect(stateHash(worldOf(third.link))).toBe(stateHash(worldOf(second.link)));
});

test('going back and saving something new forks, and never touches the old future', async () => {
  const { session, link, shelf } = await played();
  link.restore();
  await session.settled();
  expect((await shelf.read()).commands).toHaveLength(2);
  link.checkpoint();
  await session.settled();
  expect((await shelf.read('main')).commands).toHaveLength(2);
  const { current } = await shelf.branches();
  expect(current).toBe('b2');
  expect((await shelf.read('b2')).commands).toHaveLength(0);
});

test('requests sent while a restore is loading wait for it', async () => {
  const { session, link, run } = await played();
  link.restore();
  link.setSpeed(20);
  await session.settled();
  expect(worldOf(link).tick).toBe(120);
  run(160);
  expect(worldOf(link).tick).toBeGreaterThan(120);
});

test('with nothing saved, Restore is refused and the game goes on', async () => {
  const { session, link, seen } = connect({ seed: null });
  link.restore();
  await session.settled();
  expect(seen.at(-1)).toMatchObject({ type: 'Fault', fatal: false, message: 'there is no saved game' });
  link.init('aurel');
  expect(worldOf(link).tick).toBe(0);
});

test('a new game replaces the old saves and log', async () => {
  const { session, link, shelf } = await played();
  link.init('seed-1');
  await session.settled();
  const { saves, commands } = await shelf.read();
  expect(saves.map((s) => [s.save.snapshot.seed, s.save.tick])).toEqual([['seed-1', 0]]);
  expect(commands).toEqual([]);
});

test('a failed write keeps the earlier save, reports once and stops autosaving until asked again', async () => {
  const { session, link, shelf, seen, runToTick } = await played();
  const apply = shelf.apply.bind(shelf);
  shelf.apply = () => Promise.reject(new Error('quota exceeded'));
  const faults = () => seen.filter((p) => p.type === 'Fault');
  link.setSpeed(20);
  runToTick(490);
  await session.settled();
  expect(faults()).toHaveLength(1);
  expect(faults()[0]).toMatchObject({ fatal: false, message: expect.stringContaining('quota exceeded') as string });
  layPath(link, 3);
  await session.settled();
  shelf.apply = apply;
  expect((await shelf.read()).saves.map((s) => s.save.tick).sort((a, b) => a - b)).toEqual([0, 120]);
  // The game never stopped, and a manual checkpoint also writes the command that was missed.
  link.checkpoint();
  await session.settled();
  expect((await shelf.read()).commands).toHaveLength(3);
  expect((await shelf.read()).saves.map((s) => s.save.tick)).toContain(worldOf(link).tick);
  expect(faults()).toHaveLength(1);
});

/** Plays on from `played`, so the three saves kept are those of days 61, 91 and 121. */
async function playedLong() {
  const game = await played();
  game.link.setSpeed(20);
  game.runToTick(490);
  await game.session.settled();
  return game;
}
const kept = async (shelf: { read: MemoryShelf['read'] }) => (await shelf.read()).saves.map((s) => s.save.tick).sort((a, b) => a - b);

test('the saves are listed newest first, without a damaged one, and listing changes nothing', async () => {
  const { session, link, shelf, seen } = await playedLong();
  const damaged = (await shelf.read()).saves.find(({ save }) => save.tick === 360);
  if (!damaged) throw new Error('no save to damage');
  await shelf.apply({ save: { slot: damaged.slot, save: { ...damaged.save, checksum: 'wrong' } } });
  const before = worldOf(link).tick;
  link.listSaves();
  await session.settled();
  expect(seen.at(-1)).toMatchObject({ type: 'Saves', ticks: [480, 240] });
  expect(worldOf(link).tick).toBe(before);
  expect(await kept(shelf)).toEqual([240, 360, 480]);
});

test('a replay keeps every save, so the player can go back again, and saving resumes after the last one', async () => {
  const { session, link, shelf, runToTick } = await playedLong();
  const hash = stateHash(worldOf(link));
  const end = worldOf(link).tick;
  link.restore({ tick: 240 as typeof end, replay: true });
  await session.settled();
  expect(worldOf(link).tick).toBe(240);
  link.setSpeed(1);
  runToTick(250);
  link.checkpoint();
  link.setSpeed(1);
  runToTick(end);
  await session.settled();
  expect(stateHash(worldOf(link))).toBe(hash);
  expect(await kept(shelf)).toEqual([240, 360, 480]);
  link.checkpoint();
  await session.settled();
  expect(await kept(shelf)).toEqual([360, 480, end]);
});

test('a new command after going back forks even when no old command followed, and the old saves stay', async () => {
  const { session, link, shelf, runToTick } = await playedLong();
  const before = await kept(shelf);
  link.restore({ tick: 240 as never, replay: true });
  await session.settled();
  layPath(link, 3);
  await session.settled();
  expect(await kept(shelf)).toEqual(before);
  expect((await shelf.read('b2')).saves.map((s) => s.save.tick)).toEqual([240]);
  link.setSpeed(20);
  runToTick(300);
  const reopened = connect({ seed: null, shelf });
  reopened.link.restore({ replay: true });
  await reopened.session.settled();
  reopened.link.setSpeed(1);
  reopened.runToTick(worldOf(link).tick);
  expect(stateHash(worldOf(reopened.link))).toBe(stateHash(worldOf(link)));
});

// Phase 4 exit run: the UI's copy of the revision can lag the worker's, so the worker itself must not save the
// same state twice. Two checkpoints with no tick between leave one save; a change between them saves again.
test('a checkpoint of an unchanged island writes nothing', async () => {
  const shelf = new MemoryShelf();
  const { session, link, run } = connect({ shelf });
  link.setSpeed(20);
  run(200);
  link.pause();
  await session.settled();
  const count = async () => (await shelf.read()).saves.length;
  link.checkpoint();
  await session.settled();
  const once = await count();
  link.checkpoint();
  await session.settled();
  expect(await count()).toBe(once);
  const ticks = (await shelf.read()).saves.map(({ save }) => save.tick);
  expect(new Set(ticks).size).toBe(ticks.length);
  link.setSpeed(20);
  run(100);
  link.pause();
  link.checkpoint();
  await session.settled();
  expect(await count()).toBeGreaterThan(once);
});

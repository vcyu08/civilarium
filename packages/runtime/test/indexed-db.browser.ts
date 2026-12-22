import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import { createVillage, stateHash } from '@civilarium/sim-core';
import { IndexedDbShelf } from '../indexed-db.ts';
import { openSimulation } from '../messages.ts';
import { makeSave, SaveFile } from '../saves.ts';
import type { Shelf } from '../shelf.ts';
import { at, connect, worldOf } from './connect.ts';

test('a game saved in IndexedDB is restored and replayed by a later session', async () => {
  const name = `test-${crypto.randomUUID()}`;
  const first = connect({ shelf: new IndexedDbShelf(name) });
  first.link.setSpeed(20);
  first.runToTick(130);
  first.link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
  first.link.setSpeed(20);
  first.runToTick(200);
  await first.session.settled();
  const again = connect({ seed: null, shelf: new IndexedDbShelf(name) });
  again.link.restore({ replay: true });
  await again.session.settled();
  expect(worldOf(again.link).tick).toBe(120);
  again.link.setSpeed(20);
  again.runToTick(worldOf(first.link).tick);
  expect(stateHash(worldOf(again.link))).toBe(stateHash(worldOf(first.link)));
});

test('a change that fails part way writes nothing', async () => {
  const shelf: Shelf = new IndexedDbShelf(`test-${crypto.randomUUID()}`);
  const save = makeSave(createVillage('aurel'), 0);
  await shelf.apply({ save: { slot: 0, save }, active: 0 });
  // A function cannot be stored, so the second part of this change throws after the first was requested.
  const broken = { ...save, snapshot: (() => 0) as never };
  await expect(shelf.apply({ append: { from: 0, entries: [{ tick: tick(0), command: {} as never }] }, save: { slot: 1, save: broken } })).rejects.toThrow();
  const after = await shelf.read();
  expect(after.commands).toEqual([]);
  expect(after.saves).toEqual([{ slot: 0, save }]);
  expect(after.active).toBe(0);
});

test('the real worker keeps its saves after it is closed', { timeout: 30_000 }, async () => {
  const edge = [at(0, 1), at(0, 2)] as const;
  const shelf = new IndexedDbShelf('worker-test');
  const first = openSimulation((packet) => {
    if (packet.type === 'FullState') first.queue({ type: 'PlacePath', edge, edgeRevision: 0 });
  }, 'worker-test');
  first.init('aurel');
  // Nothing tells the UI that a command is on disk, so look for it there before closing the worker.
  await expect.poll(async () => (await shelf.read()).commands.length, { timeout: 10_000 }).toBe(1);
  first.close();
  const before = createVillage('aurel').edges.length;
  const built = await new Promise<number>((resolve, reject) => {
    const link = openSimulation((packet) => {
      if (packet.type === 'Fault') reject(new Error(packet.message));
      if (packet.type === 'FullState') link.setSpeed(20);
      const added = (link.world?.edges.length ?? 0) - before;
      if (added > 0) { link.close(); resolve(added); }
    }, 'worker-test');
    link.restore({ replay: true });
  });
  expect(built).toBe(1);
});

// Phase 6 Task 1: a fork lives beside main in the same stores and never touches main's records.
test('a fork in IndexedDB leaves main byte for byte, and trimming main never reaches the fork', async () => {
  const shelf = new IndexedDbShelf(`test-${crypto.randomUUID()}`);
  const file = new SaveFile(shelf);
  const entry = (seq: number) => ({ tick: tick(seq), command: { type: 'CancelProject', seq, tick: tick(seq), queueId: 5, targetRevision: 0 } }) as never;
  await file.write(0, [entry(1), entry(2)], makeSave(createVillage('aurel'), 2));
  const before = JSON.stringify(await shelf.read());
  const { branch } = await file.fork((await file.load()).save);
  await file.write(2, [entry(3)]);
  expect(JSON.stringify(await shelf.read())).toBe(before);
  expect(await shelf.branches()).toEqual({ branches: [branch], current: branch.id });
  expect((await file.load()).commands.map((c) => c.command.seq)).toEqual([1, 2, 3]);
  // Main's own keys are numbers; cutting its log from position 0 leaves the fork's commands where they are.
  await shelf.apply({ keepCommands: 0 });
  expect((await shelf.read(branch.id)).commands).toHaveLength(1);
});

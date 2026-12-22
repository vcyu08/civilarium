import { expect, test } from 'vitest';
import { allocateId, tick } from '@civilarium/contracts';
import type { Command, LoggedCommand } from '@civilarium/contracts';
import { canonicalText, createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { makeSave, SaveFile } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';

// Phase 6 Task 1 (TDD section 02's Branch record): forking at a save leaves the parent exactly as it was.

const entry = (seq: number, at: number): LoggedCommand<Command> =>
  ({ tick: tick(at), command: { type: 'CancelProject', seq, tick: tick(at), queueId: 5 as never, targetRevision: 0 } });
function saveAt(at: number, cursor = 0) {
  const world = createVillage('aurel');
  runUntil(world, [], tick(at), citizenRules);
  return makeSave(world, cursor);
}
/** Every saved byte of a branch: its saves, active slot and commands. */
const bytes = async (shelf: MemoryShelf, branch = 'main') => canonicalText(await shelf.read(branch));

test('a new world is on the main branch, in schema version 3', () => {
  const world = createVillage('aurel');
  expect([world.branchId, world.schemaVersion]).toEqual(['main', '3']);
});

test('forking at a save records its parent, tick, hash, rules and log position, and makes the fork current', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [entry(1, 2)], saveAt(4, 1));
  await file.write(1, [entry(2, 6)], saveAt(8, 2));
  const { save } = await file.load(tick(4));
  const { branch, world } = await file.fork(save);
  expect(branch).toEqual({
    id: 'b2', parentId: 'main', forkTick: 4, snapshotHash: save.checksum, rulesHash: save.contentHash, commandCursor: 1, scenario: [],
  });
  expect(world.branchId).toBe('b2');
  expect(world.tick).toBe(4);
  expect(await shelf.branches()).toEqual({ branches: [branch], current: 'b2' });
});

test('the parent keeps every save and command byte for byte while the fork plays on', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [entry(1, 2)], saveAt(4, 1));
  await file.write(1, [entry(2, 6), entry(3, 7)], saveAt(8, 3));
  const before = await bytes(shelf);
  const { save } = await file.load(tick(4));
  const { world } = await file.fork(save);
  runUntil(world, [], tick(12), citizenRules);
  await file.write(1, [entry(9, 10)], makeSave(world, 2));
  await file.truncate(1, tick(4));
  await file.write(1, [entry(10, 11)], makeSave(world, 2));
  expect(await bytes(shelf)).toBe(before);
  // The fork's log is the parent's first command, then its own.
  expect((await file.load()).commands.map((c) => c.command.seq)).toEqual([1, 10]);
  // The parent opens as it was.
  file.use('main');
  const main = await file.load();
  expect([main.save.tick, main.commands.map((c) => c.command.seq)]).toEqual([8, [1, 2, 3]]);
});

test('a fork of a fork joins both prefixes', async () => {
  const file = new SaveFile(new MemoryShelf());
  await file.write(0, [entry(1, 1), entry(2, 2)], saveAt(4, 2));
  const first = await file.fork((await file.load()).save);
  await file.write(2, [entry(3, 5)], makeSave({ ...first.world, tick: tick(6) }, 3));
  const second = await file.fork((await file.load()).save);
  expect(second.branch).toMatchObject({ id: 'b3', parentId: 'b2', commandCursor: 3 });
  await file.write(3, [entry(4, 7)]);
  expect((await file.load()).commands.map((c) => c.command.seq)).toEqual([1, 2, 3, 4]);
});

test('entity IDs continue from the save, so none is reused within the fork', async () => {
  const file = new SaveFile(new MemoryShelf());
  const base = saveAt(40);
  await file.write(0, [], base);
  const { world } = await file.fork((await file.load()).save);
  const { id } = allocateId(world.nextId);
  const used = [...base.snapshot.buildings.map((b) => b.id), ...base.snapshot.citizens.map((c) => c.id), ...base.snapshot.households.map((h) => h.id)];
  expect(world.nextId).toEqual(base.snapshot.nextId);
  expect(used.every((u) => u < id)).toBe(true);
});

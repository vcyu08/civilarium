import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import type { Command, LoggedCommand } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { makeSave, SaveFile } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';
import { family } from '../../sim-systems/test/family.ts';

const entry = (seq: number, at: number): LoggedCommand<Command> =>
  ({ tick: tick(at), command: { type: 'CancelProject', seq, tick: tick(at), queueId: 5 as never, targetRevision: 0 } });
/** A save at a tick, with `cursor` commands said to be behind it. */
function saveAt(at: number, cursor = 0) {
  const world = createVillage('aurel');
  runUntil(world, [], tick(at), citizenRules);
  return makeSave(world, cursor);
}

test('a save holds the snapshot, the content hash, the log position and a checksum', () => {
  const save = saveAt(8, 2);
  expect(Object.keys(save).sort()).toEqual(['checksum', 'contentHash', 'logCursor', 'rulesVersion', 'snapshot', 'tick']);
  expect(save).toMatchObject({ tick: 8, logCursor: 2, checksum: stateHash(save.snapshot), contentHash: save.snapshot.rulesHash });
});

test('three saves are kept and the oldest makes way', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  for (const at of [0, 4, 8, 12, 16]) await file.write(0, [], saveAt(at));
  const { saves } = await shelf.read();
  expect(saves.map((s) => s.save.tick).sort((a, b) => a - b)).toEqual([8, 12, 16]);
  expect((await file.load()).save.tick).toBe(16);
});

test('load finds the nearest save at or before a tick, with the whole log', async () => {
  const file = new SaveFile(new MemoryShelf());
  await file.write(0, [], saveAt(4));
  await file.write(0, [entry(1, 5)], saveAt(8, 1));
  await file.write(1, [entry(2, 9)]);
  const at = async (t: number) => (await file.load(tick(t))).save.tick;
  expect([await at(4), await at(7), await at(8), await at(99)]).toEqual([4, 4, 8, 8]);
  expect((await file.load()).commands.map((c) => c.command.seq)).toEqual([1, 2]);
  await expect(file.load(tick(3))).rejects.toThrow('no saved game');
});

test('a damaged save is passed over for the one before it', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [], saveAt(4));
  const good = saveAt(8);
  await file.write(0, [], good);
  const slot = (await shelf.read()).saves.find((s) => s.save.tick === 8)?.slot ?? -1;
  await shelf.apply({ save: { slot, save: { ...good, snapshot: { ...good.snapshot, topologyVersion: 99 } } } });
  expect((await file.load()).save.tick).toBe(4);
  await shelf.apply({ save: { slot, save: { ...good, logCursor: 3 } } });
  expect((await file.load()).save.tick).toBe(4);
});

test('a save from other rules opens only read-only, and one from a newer or unknown earlier format is refused; all left alone', async () => {
  // Phase 6 Task 8 (decision 4): other rules are no longer refused, but said, so the session opens them read-only.
  const otherShelf = new MemoryShelf();
  const other = makeSave({ ...createVillage('aurel'), rulesHash: 'other' }, 0);
  await otherShelf.apply({ save: { slot: 0, save: other }, active: 0 });
  expect((await new SaveFile(otherShelf).load()).otherRules).toBe(`${other.rulesVersion ?? ''} · other`);
  expect((await otherShelf.read()).saves).toEqual([{ slot: 0, save: other }]);
  for (const [change, reason] of [[{ schemaVersion: '4' }, 'newer version'], [{ schemaVersion: '1' }, 'earlier version']] as const) {
    const shelf = new MemoryShelf();
    const world = { ...createVillage('aurel'), ...change };
    const save = makeSave(world, 0);
    await shelf.apply({ save: { slot: 0, save }, active: 0 });
    await expect(new SaveFile(shelf).load()).rejects.toThrow(reason);
    expect((await shelf.read()).saves).toEqual([{ slot: 0, save }]);
  }
});

test('a save that does not read back correctly never becomes the active one', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [], saveAt(4));
  shelf.readSave = () => Promise.resolve(null);
  await expect(file.write(0, [], saveAt(8))).rejects.toThrow('read back');
  const { active, saves } = await shelf.read();
  expect(saves.find((s) => s.slot === active)?.save.tick).toBe(4);
});

test('the active save is never the one overwritten', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  for (const at of [4, 8, 12]) await file.write(0, [], saveAt(at));
  const oldest = (await shelf.read()).saves.find((s) => s.save.tick === 4)?.slot ?? -1;
  await shelf.apply({ active: oldest });
  await new SaveFile(shelf).write(0, [], saveAt(6));
  expect((await shelf.read()).saves.map((s) => s.save.tick).sort((a, b) => a - b)).toEqual([4, 6, 12]);
});

test('truncating drops later commands and only the saves that depend on them', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [], saveAt(4));
  await file.write(0, [entry(1, 5)], saveAt(8, 1));
  await file.write(1, [entry(2, 9)], saveAt(12, 2));
  await file.truncate(1, tick(8));
  const after = await shelf.read();
  expect(after.commands).toHaveLength(1);
  expect(after.saves.map((s) => s.save.tick).sort((a, b) => a - b)).toEqual([4, 8]);
  expect((await file.load()).save.tick).toBe(8);
});

test('a save with citizens and households reloads to the same hash', async () => {
  const world = family();
  runUntil(world, [], tick(8), citizenRules);
  const file = new SaveFile(new MemoryShelf());
  await file.write(0, [], makeSave(world, 0));
  const { save } = await file.load();
  expect(save.snapshot.citizens).toHaveLength(20);
  expect(stateHash(save.snapshot)).toBe(stateHash(world));
});

test('a save whose references are broken is refused with the reason and left alone', async () => {
  const world = family();
  world.citizens = world.citizens.map((c) => ({ ...c, homeId: null }));
  const save = makeSave(world, 0);
  const shelf = new MemoryShelf();
  await shelf.apply({ save: { slot: 0, save }, active: 0 });
  await expect(new SaveFile(shelf).load()).rejects.toThrow(/damaged.*has no home/);
  expect((await shelf.read()).saves).toEqual([{ slot: 0, save }]);
});

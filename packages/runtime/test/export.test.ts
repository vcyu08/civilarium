import { expect, test } from 'vitest';
import { stateHash } from '@civilarium/sim-core';
import { parseExport } from '../export.ts';
import { ROOT } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';
import { at, connect, worldOf } from './connect.ts';

// Phase 6 Task 9 (decision 6): one file holding the save, its whole command log, its branch record and rules version,
// as canonical JSON. Import checks it as a load does, and never replaces anything.

const exported = async (game: ReturnType<typeof connect>, place?: { branchId: string; slot: number }) => {
  game.link.exportSave(place);
  await game.session.settled();
  const file = game.link.exported;
  if (!file) throw new Error('nothing exported');
  return file;
};
const played = async () => {
  const game = connect();
  game.link.setSpeed(20);
  game.runToTick(130);
  game.link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
  game.link.setSpeed(20);
  game.runToTick(250);
  await game.session.settled();
  return game;
};

test('an exported save imports into a fresh browser to the same hash, and plays on the same', async () => {
  const first = await played();
  const file = await exported(first);
  expect(file.fileName).toMatch(/^civilarium-aurel-main-day-\d+\.json$/);
  const { save } = parseExport(file.text);
  const fresh = connect({ seed: null, shelf: new MemoryShelf() });
  fresh.link.importSave(file.text);
  await fresh.session.settled();
  expect(stateHash(worldOf(fresh.link))).toBe(save.checksum);
  // The original goes back to the same save and plays on; so does the import.
  first.link.restore({ tick: save.tick, replay: true });
  await first.session.settled();
  for (const game of [first, fresh]) { game.link.setSpeed(20); game.runToTick(400); }
  await Promise.all([first.session.settled(), fresh.session.settled()]);
  expect(worldOf(fresh.link).tick).toBe(worldOf(first.link).tick);
  expect(stateHash(worldOf(fresh.link))).toBe(stateHash(worldOf(first.link)));
});

test('importing beside a game already there adds a branch and leaves every save and log as it was', async () => {
  const file = await exported(await played());
  const host = await played();
  const shelf = host.shelf as MemoryShelf;
  const before = JSON.stringify([await shelf.read('main'), (await shelf.branches()).branches]);
  host.link.importSave(file.text);
  await host.session.settled();
  expect(worldOf(host.link).branchId).toBe('b2');
  expect(await shelf.branches()).toMatchObject({ current: 'b2', branches: [{ id: 'b2', parentId: null, scenario: ['imported:main'] }] });
  expect(JSON.stringify([await shelf.read('main'), (await shelf.branches()).branches.filter((b) => b.id !== 'b2')])).toBe(before);
});

test('a fork exported to a fresh browser keeps its id, and the next fork there does not reuse it', async () => {
  const game = await played();
  game.link.restore({ tick: 120 as never, replay: true });
  await game.session.settled();
  game.link.queue({ type: 'PlacePath', edge: [at(0, 2), at(0, 3)], edgeRevision: 0 });
  game.link.setSpeed(20);
  game.runToTick(300);
  await game.session.settled();
  expect(worldOf(game.link).branchId).toBe('b2');
  const file = await exported(game);
  const fresh = connect({ seed: null, shelf: new MemoryShelf() });
  fresh.link.importSave(file.text);
  await fresh.session.settled();
  expect(worldOf(fresh.link).branchId).toBe('b2');
  expect(stateHash(worldOf(fresh.link))).toBe(parseExport(file.text).save.checksum);
  // Play on and save there, go back to the imported save itself, and do something new: that forks.
  fresh.link.setSpeed(20);
  fresh.runToTick(worldOf(fresh.link).tick + 40);
  fresh.link.checkpoint();
  await fresh.session.settled();
  fresh.link.restore({ branchId: 'b2', slot: ROOT, replay: true });
  await fresh.session.settled();
  fresh.link.queue({ type: 'PlacePath', edge: [at(0, 3), at(0, 4)], edgeRevision: 0 });
  await fresh.session.settled();
  expect(worldOf(fresh.link).branchId).toBe('b3');
});

test('a damaged or foreign file is refused, and nothing is written', async () => {
  const file = await exported(await played());
  const parsed = JSON.parse(file.text) as { save: { checksum: string } };
  parsed.save.checksum = `${parsed.save.checksum.slice(0, -1)}0`;
  for (const [text, reason] of [[JSON.stringify(parsed), 'damaged'], ['{"hello":1}', 'not a Civilarium save'], ['not json', 'not a Civilarium save']] as const) {
    const shelf = new MemoryShelf();
    const fresh = connect({ seed: null, shelf });
    fresh.link.importSave(text);
    await fresh.session.settled();
    expect(fresh.seen.filter((p) => p.type === 'Fault').at(-1)).toMatchObject({ fatal: false, message: expect.stringContaining(reason) });
    expect(await shelf.read()).toMatchObject({ saves: [], active: null, commands: [] });
    expect((await shelf.branches()).branches).toEqual([]);
  }
});

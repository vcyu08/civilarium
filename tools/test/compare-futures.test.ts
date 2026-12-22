import { expect, test } from 'vitest';
import { BOOKMARK, compareFutures, END, openGame, replayFromBookmark } from '../headless/compare-futures.ts';

// Phase 6 Task 3 (decision 1): opening a save is free; the first command after it forks. Both futures are kept.

test('GDD steps 1-3: the dock forks a branch at the bookmark, and both futures keep their saves', { timeout: 60_000 }, async () => {
  const { shelf, bookmark, a, b } = await compareFutures();
  expect(bookmark).toMatchObject({ branchId: 'main', tick: BOOKMARK, name: 'Before the drought' });
  expect(a.branchId).toBe('main');
  expect(b.branchId).toBe('b2');
  expect(a.world.buildings.some((x) => x.type === 'dock')).toBe(false);
  expect(b.world.buildings.some((x) => x.type === 'dock')).toBe(true);
  expect(await shelf.branches()).toMatchObject({ branches: [{ id: 'b2', parentId: 'main', forkTick: BOOKMARK }], current: 'b2' });
  // Branch A's saves after the bookmark survive the fork, and Branch B has its own.
  const latest = async (branch: string) => Math.max(...(await shelf.read(branch)).saves.map((s) => s.save.tick));
  expect(await latest('main')).toBe(END);
  expect(await latest('b2')).toBe(END);
  // Each replays from the bookmark's moment to its own day-450 hash, at every speed.
  const forkSave = (await shelf.read('b2')).saves.find((s) => s.save.tick === BOOKMARK);
  if (!forkSave) throw new Error('the fork has no save at the bookmark');
  for (const speed of [1, 20] as const) {
    expect(await replayFromBookmark(shelf, 'main', bookmark.slot, speed)).toBe(a.hash);
    expect(await replayFromBookmark(shelf, 'b2', forkSave.slot, speed)).toBe(b.hash);
  }
});

test('opening an earlier save and only looking forks nothing; continuing from the newest save stays on its branch', { timeout: 60_000 }, async () => {
  const game = openGame((await compareFutures()).shelf.copy());
  game.link.restore({ branchId: 'main', replay: true });
  await game.session.settled();
  expect(game.world().branchId).toBe('main');
  game.runTo(END + 8);
  await game.session.settled();
  expect(game.world().branchId).toBe('main');
});

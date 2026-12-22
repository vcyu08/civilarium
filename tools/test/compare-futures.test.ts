import { expect, test } from 'vitest';
import { BOOKMARK, compareFutures, END, finished, headless, latestPlace, openGame, replayFromBookmark, waitFor } from '../headless/compare-futures.ts';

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

// Phase 6 Task 5 (decision 3): GDD step 4. The worker's comparison, aligned at day 450, against a headless run.
test('GDD step 4: the comparison at day 450 matches a headless run of each branch, and lists the dock', { timeout: 120_000 }, async () => {
  const { shelf, bookmark } = await compareFutures();
  const game = openGame(shelf);
  game.link.restore({ replay: true });
  await game.session.settled();
  const [a, b] = await Promise.all([latestPlace(shelf, 'main'), latestPlace(shelf, 'b2')]);
  const job = game.link.compare(a, b, 450);
  const result = await finished(game, job);
  expect(result.day).toBe(450);
  expect(result.fromDay).toBe(331);
  expect(result.a.series.at(0)?.day).toBe(331);
  expect(result.a.series.at(-1)?.day).toBe(450);
  const [headA, headB] = [await headless(shelf, 'main', END), await headless(shelf, 'b2', END)];
  expect(result.a.series.at(-1)).toEqual({ day: 450, ...headA });
  expect(result.b.series.at(-1)).toEqual({ day: 450, ...headB });
  for (const key of ['food', 'water', 'timber', 'population', 'knowledge'] as const) expect(result.delta[key]).toBe(headB[key] - headA[key]);
  expect(result.changed).toEqual([{ branchId: 'b2', tick: BOOKMARK, command: expect.objectContaining({ type: 'PlaceBuilding', recipe: 'dock' }) }]);
  expect(bookmark.tick).toBe(BOOKMARK);
});

test('a comparison canceled midway says so, and leaves both branches byte for byte', { timeout: 120_000 }, async () => {
  const { shelf } = await compareFutures();
  const before = JSON.stringify([await shelf.read('main'), await shelf.read('b2'), await shelf.branches()]);
  const game = openGame(shelf);
  game.link.restore({ replay: true });
  await game.session.settled();
  const [a, b] = await Promise.all([latestPlace(shelf, 'main'), latestPlace(shelf, 'b2')]);
  const job = game.link.compare(a, b);
  await waitFor(() => (game.link.progress?.jobId === job && game.link.progress.done > 0 ? true : null));
  game.link.cancelJob(job);
  await waitFor(() => (game.link.progress?.canceled === true ? true : null));
  expect(game.link.comparison).toBeNull();
  expect(JSON.stringify([await shelf.read('main'), await shelf.read('b2'), await shelf.branches()])).toBe(before);
});

import { expect, test } from 'vitest';
import { connect, worldOf } from './connect.ts';

// Phase 6 Task 4 (decision 2): nothing is removed except a save the player deletes, one at a time.

test('the list carries every branch, and deleting one save removes it alone', async () => {
  const { link, session, shelf, runToTick } = connect();
  link.setSpeed(20);
  runToTick(40);
  link.bookmark('Before the drought');
  link.setSpeed(20);
  runToTick(400);
  await session.settled();
  link.listSaves();
  await session.settled();
  expect(link.branches).toEqual({ branches: [], current: 'main' });
  const before = link.saves ?? [];
  const target = before.find((e) => e.name === null && e.tick < worldOf(link).tick);
  if (!target) throw new Error('no older autosave');
  const logBefore = JSON.stringify((await shelf.read()).commands);
  link.deleteSave(target.branchId, target.slot);
  await session.settled();
  // The worker answers with the list as it now stands.
  expect(link.saves?.map((e) => e.slot)).toEqual(before.filter((e) => e !== target).map((e) => e.slot));
  expect(JSON.stringify((await shelf.read()).commands)).toBe(logBefore);
  // Play and the next save go on as before.
  link.checkpoint();
  await session.settled();
  expect(link.fault).toBeNull();
});

test('a delete of a save that is not there changes nothing and says so', async () => {
  const { link, session, seen, runToTick } = connect();
  link.setSpeed(20);
  runToTick(40);
  await session.settled();
  link.deleteSave('b9', 0);
  await session.settled();
  expect(seen.filter((p) => p.type === 'Fault').at(-1)).toMatchObject({ fatal: false, message: expect.stringMatching(/no such save/) });
});

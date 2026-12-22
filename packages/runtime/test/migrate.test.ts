import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { migrated } from '../migrate.ts';
import { makeSave } from '../saves.ts';
import type { Save } from '../shelf.ts';
import { MemoryShelf } from '../shelf.ts';
import { connect, worldOf } from './connect.ts';

// Phase 6 Task 7 (decision 5, TDD section 02): verify the hash before migrating, migrate one version at a time on a
// copy and validate again; leave a newer version untouched.

const played = (until: number): World => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(until), citizenRules);
  return world;
};

/** A version-2 save as Phase 5 wrote it: no branchId, schema '2', its checksum over those bytes. */
export function versionTwo(world: World): Save {
  const snapshot = Object.fromEntries(Object.entries(structuredClone(world)).filter(([key]) => key !== 'branchId')) as unknown as World;
  Object.assign(snapshot, { schemaVersion: '2' });
  return { ...makeSave(world, 0), snapshot, checksum: stateHash(snapshot) };
}

const shelfWith = async (save: Save) => {
  const shelf = new MemoryShelf();
  await shelf.apply({ save: { slot: 0, save }, active: 0 });
  return shelf;
};

test('the 2-to-3 step adds the branch and nothing else, on a copy', () => {
  const world = played(120);
  const old = versionTwo(world);
  const bytes = JSON.stringify(old);
  const result = migrated(old);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.save.snapshot).toEqual(world);
  expect(result.save.checksum).toBe(stateHash(world));
  expect(JSON.stringify(old)).toBe(bytes);
});

test('a version-2 save opens as version 3, plays on identically, and is not rewritten by opening', async () => {
  const shelf = await shelfWith(versionTwo(played(120)));
  const before = JSON.stringify(await shelf.read());
  const game = connect({ seed: null, shelf });
  game.link.restore({ replay: true });
  await game.session.settled();
  expect(worldOf(game.link)).toMatchObject({ schemaVersion: '3', branchId: 'main', tick: 120 });
  expect(JSON.stringify(await shelf.read())).toBe(before);
  game.link.setSpeed(20);
  game.runToTick(400);
  await game.session.settled();
  const direct = played(worldOf(game.link).tick);
  expect(stateHash(worldOf(game.link))).toBe(stateHash(direct));
});

test('a damaged version-2 save is refused before any step runs, and left byte for byte', async () => {
  const old = versionTwo(played(120));
  const damaged = { ...old, checksum: `${old.checksum.slice(0, -1)}0` };
  expect(migrated(damaged)).toEqual({ ok: false, problem: 'this save is damaged' });
  const shelf = await shelfWith(damaged);
  const before = JSON.stringify(await shelf.read());
  const game = connect({ seed: null, shelf });
  game.link.restore({ replay: true });
  await game.session.settled();
  expect(game.seen.filter((p) => p.type === 'Fault').at(-1)).toMatchObject({ message: 'this save is damaged' });
  expect(JSON.stringify(await shelf.read())).toBe(before);
});

test('a save from a newer version is listed with its reason, never opened, and left byte for byte', async () => {
  const world = played(120);
  const future = { ...makeSave(world, 0), snapshot: { ...structuredClone(world), schemaVersion: '4' } };
  const shelf = await shelfWith(future);
  const before = JSON.stringify(await shelf.read());
  const game = connect({ seed: null, shelf });
  game.link.restore({ replay: true });
  await game.session.settled();
  expect(game.seen.filter((p) => p.type === 'Fault').at(-1)).toMatchObject({ message: 'this save was made by a newer version of the game' });
  expect(JSON.stringify(await shelf.read())).toBe(before);
});

test('a version with no step to it is still refused as earlier', () => {
  const world = played(8);
  const ancient = { ...makeSave(world, 0), snapshot: { ...structuredClone(world), schemaVersion: '1' } };
  expect(migrated({ ...ancient, checksum: stateHash(ancient.snapshot) })).toEqual({
    ok: false, problem: 'this save was made by an earlier version of the game, which this one cannot open',
  });
});

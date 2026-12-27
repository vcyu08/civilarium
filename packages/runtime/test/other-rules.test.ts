import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, rulesHash, rulesVersion, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { exportText } from '../export.ts';
import { makeSave, rulesLabel } from '../saves.ts';
import type { Save } from '../shelf.ts';
import { MemoryShelf } from '../shelf.ts';
import { at, connect, worldOf } from './connect.ts';

// Phase 6 Task 8 (decision 4): "never silently substitute new balancing tables for historical ones". A save from other
// rules opens read-only and can be compared; continuing under these rules is its own labeled fork.

const played = (until: number): World => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(until), citizenRules);
  return world;
};
/** A save as an earlier rules version wrote it: its own rules hash and version, its checksum over those bytes. */
const earlier = (world: World): Save => {
  const snapshot = { ...structuredClone(world), rulesHash: 'earlier-rules' };
  return { ...makeSave(world, 0), snapshot, contentHash: 'earlier-rules', rulesVersion: 'phase-5.9', checksum: stateHash(snapshot) };
};
const opened = async (saves: readonly Save[]) => {
  const shelf = new MemoryShelf();
  for (const [slot, save] of saves.entries()) await shelf.apply({ save: { slot, save }, active: 0 });
  const before = JSON.stringify(await shelf.read());
  const game = connect({ seed: null, shelf });
  return { shelf, before, game };
};

test('a save from earlier rules is listed with its version and opens read-only: no clock, no commands, no saves', async () => {
  const { shelf, before, game } = await opened([earlier(played(120))]);
  game.link.restore({ replay: true });
  await game.session.settled();
  expect(game.seen.find((p) => p.type === 'Ready')).toMatchObject({ readOnly: { rulesVersion: 'phase-5.9 · earlier-' } });
  expect(game.link.readOnly).toEqual({ rulesVersion: 'phase-5.9 · earlier-', branchId: 'main', slot: 0 });
  expect(worldOf(game.link).tick).toBe(120);
  game.link.setSpeed(20);
  game.run(2000);
  expect(worldOf(game.link).tick).toBe(120);
  game.link.queue({ type: 'PlacePath', edge: [at(0, 1), at(0, 2)], edgeRevision: 0 });
  game.link.checkpoint();
  game.link.bookmark('Mine now');
  await game.session.settled();
  expect(game.seen.filter((p) => p.type === 'Reject').at(-1)).toMatchObject({ reason: 'read-only' });
  expect(JSON.stringify(await shelf.read())).toBe(before);
  game.link.listSaves();
  await game.session.settled();
  expect(game.link.saves?.[0]).toMatchObject({ problem: null, otherRules: 'phase-5.9 · earlier-', card: { rules: 'phase-5.9 · earlier-' } });
});

// Civilarium 1.3 Task 1: imported beside a game already there, an earlier save is stored again under a new branch.
// It still names its own rules version, not this one.
test('an earlier save imported beside a game keeps its own rules version in its label', async () => {
  const shelf = new MemoryShelf();
  await shelf.apply({ save: { slot: 0, save: makeSave(played(40), 0) }, active: 0 });
  const game = connect({ seed: null, shelf });
  game.link.restore({ replay: true });
  await game.session.settled();
  const save = earlier(played(120));
  game.link.importSave(exportText({ save, commands: [], branch: null }));
  await game.session.settled();
  expect(worldOf(game.link).branchId).not.toBe('main');
  expect(game.link.readOnly?.rulesVersion).toBe('phase-5.9 · earlier-');
});

// Phase 9 Task 8, the designer's option A: a version name can stay the same while the rules change (the rival's
// numbers after the Phase 8 review did), so the label adds the first 8 characters of the save's rules hash.
test('a save is labeled with its rules version and the start of its rules hash, so different rules always read differently', () => {
  const save = makeSave(played(0), 0);
  expect(rulesLabel(save)).toBe(`${rulesVersion} · ${rulesHash.slice(0, 8)}`);
  expect(rulesLabel(earlier(played(0)))).toBe('phase-5.9 · earlier-');
  expect(rulesLabel({ ...save, contentHash: 'abcdef0123456789' })).not.toBe(rulesLabel(save));
  expect(rulesLabel({ contentHash: 'abcdef0123456789' })).toBe('unknown · abcdef01');
});

test('a save from earlier rules can be compared with one from these rules', async () => {
  const { game } = await opened([earlier(played(120)), makeSave(played(240), 0)]);
  game.link.restore({ replay: true });
  await game.session.settled();
  const job = game.link.compare({ branchId: 'main', slot: 0 }, { branchId: 'main', slot: 1 });
  for (let i = 0; i < 1000 && game.link.comparison?.jobId !== job; i += 1) await new Promise((resolve) => { setTimeout(resolve, 0); });
  expect(game.link.comparison).toMatchObject({ fromDay: 30, day: 30 });
});

test('continuing under these rules forks a branch labeled with both versions, and the old save stays as it was', async () => {
  const { shelf, before, game } = await opened([earlier(played(120))]);
  game.link.restore({ replay: true });
  await game.session.settled();
  game.link.continueUnderRules({ branchId: 'main', slot: 0 });
  await game.session.settled();
  expect(game.link.readOnly).toBeNull();
  expect(worldOf(game.link)).toMatchObject({ branchId: 'b2', rulesHash, tick: 120 });
  expect(await shelf.branches()).toMatchObject({
    current: 'b2', branches: [{ id: 'b2', parentId: 'main', forkTick: 120, scenario: ['rules-from:phase-5.9 · earlier-', `rules-to:${rulesVersion} · ${rulesHash.slice(0, 8)}`] }],
  });
  game.link.setSpeed(20);
  game.runToTick(200);
  await game.session.settled();
  expect(worldOf(game.link).tick).toBeGreaterThanOrEqual(200);
  expect(JSON.stringify((await shelf.read('main')))).toBe(JSON.stringify(JSON.parse(before)));
});

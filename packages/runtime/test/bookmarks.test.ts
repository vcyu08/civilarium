import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import { balance, createVillage, HALL, rulesHash, runUntil, rulesVersion, stockLevel } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { makeSave, SaveFile, saveCard } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';
import { connect, worldOf } from './connect.ts';

// Phase 6 Task 2 (GDD "Compare two futures", step 1): a named save never rotates out and shows seed, rule version,
// stocks and household count.

const at = (t: number) => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(t), citizenRules);
  return world;
};

test('a bookmark survives 100 autosaves and keeps its name', async () => {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  await file.write(0, [], makeSave(at(0), 0));
  await file.write(0, [], makeSave(at(8), 0, undefined, 'Before the drought'));
  for (let i = 1; i <= 100; i += 1) await file.write(0, [], makeSave({ ...at(8), tick: tick(8 + i) }, 0));
  const { saves } = await shelf.read();
  expect(saves.filter((s) => s.save.name === 'Before the drought').map((s) => s.save.tick)).toEqual([8]);
  expect(saves).toHaveLength(4);
  // Cutting the branch back to before it never takes a bookmark either; the autosaves after tick 0 go.
  await file.truncate(0, tick(0));
  expect((await shelf.read()).saves.map((s) => s.save.name ?? null)).toEqual(['Before the drought']);
});

test("a bookmark's card shows seed, rule version, stocks and household count from its snapshot", () => {
  const world = at(120);
  const card = saveCard(makeSave(world, 0, undefined, 'Before the drought'));
  expect(card).toEqual({
    name: 'Before the drought', tick: 120, seed: 'aurel', rules: `${rulesVersion} · ${rulesHash.slice(0, 8)}`,
    stocks: {
      food: balance(world, HALL, 'food'), water: balance(world, HALL, 'water'), wood: balance(world, HALL, 'wood'), stone: balance(world, HALL, 'stone'),
      fish: stockLevel(world, 'fish'), forest: stockLevel(world, 'forest'),
    },
    households: world.households.filter((h) => h.memberIds.length > 0).length,
  });
  expect(card.households).toBeGreaterThan(0);
});

test('a player names the moment, and the list of saves shows it with its card', async () => {
  const { link, session, runToTick } = connect();
  link.setSpeed(20);
  runToTick(40);
  link.bookmark('Before the drought');
  await session.settled();
  link.listSaves();
  await session.settled();
  const named = link.saves?.find((e) => e.name === 'Before the drought');
  expect(named).toMatchObject({ branchId: 'main', tick: worldOf(link).tick, problem: null });
  expect(named?.card.seed).toBe('aurel');
});

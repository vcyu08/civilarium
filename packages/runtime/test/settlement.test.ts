import { expect, test } from 'vitest';
import { stateHash } from '@civilarium/sim-core';
import { settlementWorld } from '../settlement.ts';
import { MemoryShelf } from '../shelf.ts';
import type { Shelf } from '../shelf.ts';
import { connect, worldOf } from './connect.ts';

// Phase 9 Task 2: an earlier settlement's chronicle is read from its own ordinary saves, and reading writes nothing.

const contents = async (shelf: Shelf) => JSON.stringify([await shelf.branches(), await shelf.read()]);

test("a settlement is read from the save its game would open, and its saves are left exactly as they were", async () => {
  const game = connect();
  game.link.setSpeed(20);
  game.runToTick(200);
  game.link.checkpoint();
  await game.session.settled();
  const before = await contents(game.shelf);
  const read = await settlementWorld(game.shelf);
  if (!read.ok) throw new Error(read.problem);
  expect(read.world.tick).toBe(worldOf(game.link).tick);
  expect(stateHash(read.world)).toBe(stateHash(worldOf(game.link)));
  expect(await contents(game.shelf)).toBe(before);
});

test('a settlement with nothing saved says so', async () => {
  const read = await settlementWorld(new MemoryShelf());
  expect(read).toEqual({ ok: false, problem: 'there is no saved game' });
});

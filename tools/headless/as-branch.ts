import type { World } from '@civilarium/contracts';
import { stateHash } from '@civilarium/sim-core';
import { asBranch } from '@civilarium/lab';
import { compareFutures, END } from './compare-futures.ts';

/**
 * Phase 7 Task 2: plays "As this branch did" from Before the drought with branch B's own commands, to day 450.
 * Returns that hash and branch B's own, which must be equal.
 */
export async function asBranchCheck(): Promise<{ readonly commands: number; readonly played: string; readonly branch: string }> {
  const futures = await compareFutures();
  const main = await futures.shelf.read(futures.bookmark.branchId);
  const bookmark = main.saves.find((s) => s.slot === futures.bookmark.slot)?.save;
  if (!bookmark) throw new Error('no bookmark save');
  const own = (await futures.shelf.read(futures.b.branchId)).commands;
  // What forking does to the save's copy (runtime saves.ts): the world takes the new branch's ID.
  const world: World = { ...(JSON.parse(JSON.stringify(bookmark.snapshot)) as World), branchId: futures.b.branchId };
  asBranch(own).play(world, END);
  return { commands: own.length, played: stateHash(world), branch: futures.b.hash };
}

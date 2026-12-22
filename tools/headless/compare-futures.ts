import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { TileId, World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import type { Comparison, SaveEntry, Shelf, Speed } from '@civilarium/runtime';
import type { Command, LoggedCommand } from '@civilarium/contracts';
import { balance, createVillage, HALL, population, rollingCoverage, runUntil, stateHash, stockLevel, tileIdAt } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 6 (GDD "Compare two futures"): steps 1-3 through the worker protocol, on a pretend clock.

const at = (q: number, r: number): TileId => {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error(`no cell at ${q},${r}`);
  return tile;
};
/** The end of day 330, the dawn boundary of day 331, and the end of day 450. */
export const BOOKMARK = firstTickOfDay(gameDay(331));
export const END = firstTickOfDay(gameDay(451));
export const NAME = 'Before the drought';

export function openGame(shelf: Shelf) {
  let now = 0;
  const session = new Session((response) => { link.receive(structuredClone(response)); }, shelf);
  const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 'futures');
  const world = (): World => {
    if (link.fault !== null || !link.world) throw new Error(link.fault ?? 'no world');
    return link.world;
  };
  const runTo = (tick: number, speed: Speed = 20) => {
    link.setSpeed(speed);
    while (world().tick < tick) { now += 1; session.pump(now); }
    link.pause();
  };
  const saves = async (): Promise<readonly SaveEntry[]> => {
    link.listSaves();
    await session.settled();
    return link.saves ?? [];
  };
  return { session, link, world, runTo, saves };
}

export interface Futures {
  readonly shelf: MemoryShelf;
  readonly bookmark: SaveEntry;
  /** Branch A, main played on with no new construction, and Branch B, the dock, at day 450. */
  readonly a: { readonly branchId: string; readonly hash: string; readonly world: World };
  readonly b: { readonly branchId: string; readonly hash: string; readonly world: World };
}

/** Steps 1-3: bookmark day 330, play on with one farm, return to the bookmark and fund a dock. */
export async function compareFutures(): Promise<Futures> {
  const shelf = new MemoryShelf();
  const game = openGame(shelf);
  game.link.init('aurel');
  // The paths to the coast are built before the bookmark, so both futures share them.
  for (const r of [1, 2, 3, 4]) game.link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
  game.runTo(BOOKMARK);
  game.link.bookmark(NAME);
  await game.session.settled();
  const bookmark = (await game.saves()).find((e) => e.name === NAME);
  if (!bookmark) throw new Error('no bookmark');
  game.runTo(END);
  await game.session.settled();
  const a = { branchId: game.world().branchId, hash: stateHash(game.world()), world: game.world() };

  game.link.restore({ branchId: bookmark.branchId, slot: bookmark.slot, replay: true });
  await game.session.settled();
  if (game.world().tick !== BOOKMARK) throw new Error(`opened at ${game.world().tick}, not the bookmark`);
  game.link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  await game.session.settled();
  game.runTo(END);
  await game.session.settled();
  const b = { branchId: game.world().branchId, hash: stateHash(game.world()), world: game.world() };
  return { shelf, bookmark, a, b };
}

/** Opens a branch's save at the bookmark's tick and replays it to day 450, returning the state hash. */
export async function replayFromBookmark(shelf: MemoryShelf, branchId: string, slot: number, speed: Speed): Promise<string> {
  const game = openGame(shelf.copy());
  game.link.restore({ branchId, slot, replay: true });
  await game.session.settled();
  game.runTo(END, speed);
  return stateHash(game.world());
}

/** Waits, a macrotask at a time, until `check` gives a value. */
export async function waitFor<T>(check: () => T | null, tries = 10_000): Promise<T> {
  for (let i = 0; i < tries; i += 1) {
    const value = check();
    if (value !== null) return value;
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  }
  throw new Error('never happened');
}

export const finished = (game: ReturnType<typeof openGame>, job: number): Promise<Comparison> =>
  waitFor(() => {
    if (game.link.progress?.jobId === job && game.link.progress.canceled) throw new Error('canceled');
    return game.link.comparison?.jobId === job ? game.link.comparison : null;
  });

/** A branch's newest save. */
export async function latestPlace(shelf: Shelf, branchId: string): Promise<{ readonly branchId: string; readonly slot: number }> {
  const { saves } = await shelf.read(branchId);
  const [newest] = [...saves].sort((x, y) => y.save.tick - x.save.tick);
  if (!newest) throw new Error(`no save on ${branchId}`);
  return { branchId, slot: newest.slot };
}

/** A branch's whole log: its ancestors' commands up to each fork, then its own. */
async function wholeLog(shelf: Shelf, branchId: string): Promise<LoggedCommand<Command>[]> {
  const { branches } = await shelf.branches();
  const record = branches.find((b) => b.id === branchId);
  const own = (await shelf.read(branchId)).commands;
  if (!record || record.parentId === null) return [...own];
  return [...(await wholeLog(shelf, record.parentId)).slice(0, record.commandCursor), ...own];
}

/** The GDD's four measures read straight from a world played from the start with the branch's log, not rebuilt. */
export async function headless(shelf: Shelf, branchId: string, end: number) {
  const world = createVillage('aurel');
  runUntil(world, await wholeLog(shelf, branchId), end as never, citizenRules);
  const knowledge = Object.keys(world.accounts).reduce((sum, account) => sum + balance(world, account as never, 'knowledge'), 0)
    + world.ledger.filter((e) => e.commodity === 'knowledge' && e.destination === 'external:research').reduce((s, e) => s + e.quantity, 0);
  return {
    food: rollingCoverage(world, 'food'), water: rollingCoverage(world, 'water'),
    timber: stockLevel(world, 'forest') + balance(world, HALL, 'wood'), population: population(world), knowledge,
  };
}

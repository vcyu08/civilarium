import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { TileId, World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import type { SaveEntry, Shelf, Speed } from '@civilarium/runtime';
import { stateHash, tileIdAt } from '@civilarium/sim-core';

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

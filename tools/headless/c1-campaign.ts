import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Founding, TileId, World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import type { Shelf, Speed } from '@civilarium/runtime';
import { campaignRulesHash, createVillage, foundingOf, runUntil, stateHash, tileIdAt } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 9 Task 3 (decision 1): a two-settlement campaign replays to the same hashes. The first settlement builds a dock;
// the second lands among its ruin, clears it for half its materials (approved) and builds the dock again.

function at(q: number, r: number): TileId {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error(`no cell at ${q},${r}`);
  return tile;
}

/** The first settlement stops at the end of day 200; the second is played to the end of day 120. */
const FIRST_END = firstTickOfDay(gameDay(201));
const SECOND_END = firstTickOfDay(gameDay(121));
const DOCK = at(0, 5);
/** The dock needs a path to the hall before it can be ordered, so it is ordered once the paths stand. */
const PATHS_BUILT = firstTickOfDay(gameDay(41));

/** A session on a pretend clock, as in A07. */
function open(shelf: Shelf) {
  let now = 0;
  const session = new Session((response) => { link.receive(structuredClone(response)); }, shelf);
  const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 'fixture');
  const world = (): World => {
    if (link.fault !== null || !link.world) throw new Error(link.fault ?? 'no world');
    return link.world;
  };
  const runTo = (tick: number, speed: Speed) => {
    link.setSpeed(speed);
    while (world().tick < tick) { now += 1; session.pump(now); }
    link.pause();
  };
  return { session, link, world, runTo };
}

const paths = (game: ReturnType<typeof open>): void => {
  // Paths are not carried from one settlement to the next, so each lays its own on a fresh island.
  for (const r of [1, 2, 3, 4]) game.link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
};

export async function c1Campaign(): Promise<void> {
  // The first settlement, played through the worker's protocol.
  const first = open(new MemoryShelf());
  first.link.init('aurel');
  paths(first);
  first.runTo(PATHS_BUILT, 20);
  first.link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: DOCK, tileRevision: 0 });
  first.runTo(FIRST_END, 20);
  await first.session.settled();
  if (!first.world().buildings.some((b) => b.type === 'dock' && b.tileId === DOCK)) throw new Error('the first settlement never built its dock');
  const founding: Founding = foundingOf(first.world(), 2);
  if (!founding.ruins.some((r) => r.type === 'dock' && r.tileId === DOCK)) throw new Error('the dock is not in the founding');

  // The second, from that founding: it clears the dock's ruin and builds the dock again.
  const shelf = new MemoryShelf();
  const second = open(shelf);
  second.link.init('aurel', undefined, founding);
  await second.session.settled();
  if (second.world().rulesHash !== campaignRulesHash) throw new Error('the second settlement is not under the campaign rules');
  // Autosaves rotate out, so the landing is kept as a bookmark to replay from (Phase 6 decision 2).
  second.link.bookmark('Landing');
  const ruin = second.world().campaign?.ruins.find((r) => r.tileId === DOCK);
  if (!ruin) throw new Error('the second settlement has no ruin of the dock');
  paths(second);
  second.link.queue({ type: 'Demolish', buildingId: ruin.id, tileRevision: 0 });
  second.runTo(PATHS_BUILT, 20);
  second.link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: DOCK, tileRevision: 1 });
  second.runTo(SECOND_END, 20);
  second.link.checkpoint();
  await second.session.settled();
  const salvage = second.world().ledger.filter((e) => e.source === 'external:demolition').map((e) => `${e.commodity} ${e.quantity}`);
  // A dock costs 16 wood and 4 stone; half is 8 and 2 (approved).
  if (salvage.join(', ') !== 'wood 8000, stone 2000') throw new Error(`clearing the ruin paid ${salvage.join(', ') || 'nothing'}`);
  if (!second.world().buildings.some((b) => b.type === 'dock' && b.tileId === DOCK)) throw new Error('the dock was not built again');

  // Replayed headless from the two command logs, each settlement reaches the same hash, and so the same founding.
  const one = createVillage('aurel');
  runUntil(one, first.session.log, FIRST_END, citizenRules);
  if (stateHash(one) !== stateHash(first.world())) throw new Error('the first settlement replays to another hash');
  if (JSON.stringify(foundingOf(one, 2)) !== JSON.stringify(founding)) throw new Error('the replayed first settlement founds another second');
  const two = createVillage('aurel', { founding });
  runUntil(two, second.session.log, SECOND_END, citizenRules);
  const expected = stateHash(second.world());
  if (stateHash(two) !== expected) throw new Error('the second settlement replays to another hash');
  // And restored from its first save and replayed at each speed, as A07 does for the island.
  for (const speed of [1, 20] as const) {
    const replay = open(shelf.copy());
    replay.link.restore({ tick: firstTickOfDay(gameDay(1)), replay: true });
    await replay.session.settled();
    if (replay.world().tick !== 0) throw new Error(`restored tick ${replay.world().tick} instead of 0`);
    replay.runTo(SECOND_END, speed);
    const actual = stateHash(replay.world());
    if (actual !== expected) throw new Error(`the second settlement replayed at ${speed}x gives ${actual}, not ${expected}`);
  }
}

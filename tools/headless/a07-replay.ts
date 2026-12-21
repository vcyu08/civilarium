import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { TileId, World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import type { Shelf, Speed } from '@civilarium/runtime';
import { createVillage, runUntil, stateHash, tileIdAt } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

function at(q: number, r: number): TileId {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error(`no cell at ${q},${r}`);
  return tile;
}

/** The end of day 330, which is the dawn boundary of day 331, and the end of day 450. */
const SAVED = firstTickOfDay(gameDay(331));
const END = firstTickOfDay(gameDay(451));

/** A session on a pretend clock, so a replay at 1x does not take two real minutes. */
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
    // One millisecond at a time is less than a tick even at 20x, so it stops exactly where asked.
    while (world().tick < tick) { now += 1; session.pump(now); }
    link.pause();
  };
  return { session, link, world, runTo };
}

/**
 * A07, the Phase 1 slice: a dock ordered on day 330 and replayed to day 450 at every speed.
 * PHASE-6: a canceled forecast must also leave its parent unchanged.
 */
export async function a07Replay(): Promise<void> {
  const shelf = new MemoryShelf();
  const game = open(shelf);
  game.link.init('aurel');
  for (const r of [1, 2, 3, 4]) game.link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
  game.runTo(SAVED, 20);
  game.link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
  await game.session.settled();
  if (game.world().queue.length !== 1) throw new Error('the dock was refused');

  const headless = createVillage('aurel');
  runUntil(headless, game.session.log, END, citizenRules);
  if (!headless.buildings.some((b) => b.type === 'dock')) throw new Error('the dock was never built');
  const expected = stateHash(headless);

  for (const speed of [1, 5, 20] as const) {
    const replay = open(shelf.copy());
    replay.link.restore({ tick: SAVED, replay: true });
    await replay.session.settled();
    if (replay.world().tick !== SAVED) throw new Error(`restored tick ${replay.world().tick} instead of ${SAVED}`);
    replay.runTo(END, speed);
    const actual = stateHash(replay.world());
    if (actual !== expected) throw new Error(`replay at ${speed}x gives ${actual}, not ${expected}`);
  }
}

import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { TileId, World } from '@civilarium/contracts';
import { MemoryShelf, runForecastJob, SaveFile, Session, SimLink } from '@civilarium/runtime';
import type { LabResponse, Shelf, Speed } from '@civilarium/runtime';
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
 * A07: a dock ordered on day 330 and replayed to day 450 at every speed. "A canceled forecast leaves the parent
 * unchanged": checked for the branch comparison (Phase 6 decision 7) and for the forecast itself (Phase 7 decision 10).
 */
export async function a07Replay(): Promise<void> {
  const shelf = new MemoryShelf();
  const game = open(shelf);
  game.link.init('aurel');
  for (const r of [1, 2, 3, 4]) game.link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
  game.runTo(SAVED, 20);
  // Autosaves rotate out by day 450, so the comparison below starts from a bookmark (Phase 6 decision 2).
  game.link.bookmark('Day 330');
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

  // The parent plays on to day 450 and saves there; a comparison of its day-330 and day-450 saves is canceled midway.
  game.runTo(END, 20);
  game.link.checkpoint();
  await game.session.settled();
  const parentHash = stateHash(game.world());
  const stored = JSON.stringify([await shelf.read(), await shelf.branches()]);
  const { saves } = await shelf.read();
  const from = saves.find((s) => s.save.tick === SAVED && s.save.name === 'Day 330');
  const to = saves.find((s) => s.save.tick === END);
  if (!from || !to) throw new Error(`no saves at days 330 and 450: ${saves.map((s) => s.save.tick).join(', ')}`);
  const job = game.link.compare({ branchId: 'main', slot: from.slot }, { branchId: 'main', slot: to.slot });
  await until(() => game.link.progress?.jobId === job && game.link.progress.done >= 1 && !game.link.progress.canceled);
  if (game.link.progress && game.link.progress.done >= game.link.progress.total) throw new Error('the job finished before it could be canceled');
  game.link.cancelJob(job);
  await until(() => game.link.progress?.canceled === true);
  if (game.link.comparison !== null) throw new Error('a canceled comparison still answered');
  if (stateHash(game.world()) !== parentHash) throw new Error('the canceled comparison changed the parent');
  if (JSON.stringify([await shelf.read(), await shelf.branches()]) !== stored) throw new Error('the canceled comparison changed storage');

  // Phase 7 decision 10: a forecast from the day-330 save, paired, canceled after its first chunk.
  const seen: LabResponse[] = [];
  let canceled = false;
  await runForecastJob(new SaveFile(shelf), {
    type: 'Forecast', jobId: 1, place: { branchId: 'main', slot: from.slot }, plans: ['hold-course', 'as-branch'], paths: 100, years: 1, forecastNumber: 1,
  }, (response) => { seen.push(response); if (response.type === 'Progress') canceled = true; }, () => canceled, () => 0);
  const last = seen.at(-1);
  if (last?.type !== 'Forecast') throw new Error(`the forecast did not answer: ${last?.type === 'Fault' ? last.message : 'nothing'}`);
  if (last.run.done !== 10 || last.run.canceledTrials !== 180) throw new Error(`the canceled forecast kept ${last.run.done} pairs`);
  if (stateHash(game.world()) !== parentHash) throw new Error('the canceled forecast changed the parent');
  if (JSON.stringify([await shelf.read(), await shelf.branches()]) !== stored) throw new Error('the canceled forecast changed storage');
}

/** Waits a macrotask at a time, so the worker's job and the requests interleave as they would across postMessage. */
async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 10_000; i += 1) {
    if (done()) return;
    await new Promise((resolve) => { setTimeout(resolve, 0); });
  }
  throw new Error('waited too long');
}

import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink, AUTOSAVE_STOPPED } from '@civilarium/runtime';
import type { Response } from '@civilarium/runtime';
import { stateHash } from '@civilarium/sim-core';

// A10 (TDD section 11): "Corrupt newest save and exceed quota. Prior checkpoint opens. Export available. No silent
// deletion." Phase 6 Task 9.

type Change = Parameters<MemoryShelf['apply']>[0];

/** A shelf whose storage fills up: once `full`, any write fails as a browser's would. Reading still works. */
class FullShelf extends MemoryShelf {
  full = false;
  override apply(change: Change): Promise<void> {
    const writes = change.save !== undefined || change.append !== undefined || change.addBranch !== undefined;
    if (this.full && writes) return Promise.reject(Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' }));
    return super.apply(change);
  }
}

function game(shelf: MemoryShelf) {
  let now = 0;
  const seen: Response[] = [];
  const session = new Session((response) => { seen.push(response); link.receive(structuredClone(response)); }, shelf);
  const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 'a10');
  const world = (): World => {
    if (!link.world) throw new Error(link.fault ?? 'no world');
    return link.world;
  };
  const runTo = (tick: number) => {
    link.setSpeed(20);
    while (world().tick < tick) { now += 1; session.pump(now); }
    link.pause();
  };
  return { session, link, seen, world, runTo };
}

const DAY = (day: number): number => firstTickOfDay(gameDay(day));

export async function a10Recovery(): Promise<{ readonly opened: number; readonly kept: number; readonly exported: string }> {
  const shelf = new FullShelf();
  const first = game(shelf);
  first.link.init('aurel');
  // Autosaves at days 31, 61 and 91 (the start of the island's save is pushed out by them).
  first.runTo(DAY(91));
  await first.session.settled();
  const ticks = (await shelf.read()).saves.map((s) => s.save.tick).sort((a, b) => b - a);
  const [newest, prior] = ticks;
  if (newest !== DAY(91) || prior !== DAY(61)) throw new Error(`autosaves at ${ticks.join(', ')}`);

  // The newest save is damaged on disk, and then storage fills up.
  const { saves } = await shelf.read();
  const bad = saves.find((s) => s.save.tick === newest);
  if (!bad) throw new Error('no newest save');
  await shelf.apply({ save: { slot: bad.slot, save: { ...bad.save, checksum: 'damaged' } } });
  shelf.full = true;
  const before = JSON.stringify([await shelf.read(), await shelf.branches()]);

  // Play on: the next autosave fails, play goes on, and saving stops until asked again.
  first.runTo(DAY(122));
  await first.session.settled();
  if (!first.seen.some((p) => p.type === 'Fault' && !p.fatal && p.message.startsWith(AUTOSAVE_STOPPED))) throw new Error('the failed save was not reported');

  // A later session opens the prior checkpoint, still under a full quota, and can export it.
  const second = game(shelf);
  second.link.restore({ replay: true });
  await second.session.settled();
  if (second.world().tick !== prior) throw new Error(`opened tick ${second.world().tick}, not the prior checkpoint ${prior}`);
  second.link.exportSave();
  await second.session.settled();
  const file = second.link.exported;
  if (!file) throw new Error('export was not available');

  // Nothing was deleted, silently or otherwise: the damaged save is still there to be looked at.
  const after = JSON.stringify([await shelf.read(), await shelf.branches()]);
  if (after !== before) throw new Error('storage changed under a full quota');

  // The file opens elsewhere at the same hash.
  const elsewhere = game(new MemoryShelf());
  elsewhere.link.importSave(file.text);
  await elsewhere.session.settled();
  if (stateHash(elsewhere.world()) !== stateHash(second.world())) throw new Error('the exported save did not import to the same hash');
  return { opened: second.world().tick, kept: (await shelf.read()).saves.length, exported: file.fileName };
}

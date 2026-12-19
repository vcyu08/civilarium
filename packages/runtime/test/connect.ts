import type { TileId, World } from '@civilarium/contracts';
import { tileIdAt } from '@civilarium/sim-core';
import { SimLink } from '../messages.ts';
import type { Response } from '../messages.ts';
import { Session } from '../session.ts';
import { MemoryShelf } from '../shelf.ts';
import type { Shelf } from '../shelf.ts';

export const at = (q: number, r: number): TileId => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};

/** A session and its UI joined by a pretend worker boundary: every packet is copied, as postMessage would. */
export function connect({ seed = 'aurel', shelf = new MemoryShelf() }: { seed?: string | null; shelf?: Shelf } = {}) {
  let now = 0;
  const seen: Response[] = [];
  const dropped = { next: false };
  const session = new Session((response) => {
    const packet = structuredClone(response);
    seen.push(packet);
    if (dropped.next && packet.type === 'Delta') { dropped.next = false; return; }
    link.receive(packet);
  }, shelf);
  const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 's1');
  if (seed !== null) link.init(seed);
  const run = (ms: number) => { for (const end = now + ms; now < end;) { now += 16; session.pump(now); } };
  /** Runs at the current speed until the worker's world reaches a tick, then pauses. It may stop a few ticks late. */
  const runToTick = (tick: number) => {
    while ((session.world?.tick ?? tick) < tick) { now += 1; session.pump(now); }
    link.pause();
  };
  return { session, link, shelf, seen, dropped, run, runToTick, raw: (packet: unknown) => { session.receive(packet, now); } };
}
export const worldOf = (link: SimLink): World => {
  if (!link.world) throw new Error('no world yet');
  return link.world;
};

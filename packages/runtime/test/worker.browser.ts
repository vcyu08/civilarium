import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash, tileIdAt } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { openSimulation } from '../messages.ts';
import type { Response } from '../messages.ts';

/** Task 11's "done when": a real worker, in real time, at 20x for 360 days. That takes 18 seconds. */
test('a worker runs the island at 20x for 360 days, matching the UI hash at every checkpoint', { timeout: 90_000 }, async () => {
  const at = (q: number, r: number) => {
    const found = tileIdAt(q, r);
    if (found === null) throw new Error('ocean');
    return found;
  };
  const year = firstTickOfDay(gameDay(361));
  const checkpoints: { tick: number; ui: string; worker: string }[] = [];
  const applied: number[] = [];
  let placedDock = false;

  const { hash, started } = await new Promise<{ hash: string; started: number }>((resolve, reject) => {
    let began = 0;
    const link = openSimulation((packet: Response) => {
      const world = link.world;
      if (packet.type === 'Fault') { link.close(); reject(new Error(packet.message)); return; }
      if (packet.type === 'Reject') { link.close(); reject(new Error(packet.reason)); return; }
      if (packet.type === 'Ack') applied.push(packet.tick);
      if (!world) return;
      if (packet.type === 'FullState') {
        for (const r of [1, 2, 3, 4]) link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
        began = performance.now();
        link.setSpeed(20);
      }
      if (packet.type !== 'Delta') return;
      if (!placedDock && world.edges.some((e) => e.endpoints[1] === at(0, 5))) {
        placedDock = true;
        link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
      }
      if (packet.hash === undefined) return;
      const ui = stateHash(world);
      checkpoints.push({ tick: world.tick, ui, worker: packet.hash });
      if (world.tick >= year) { link.close(); resolve({ hash: ui, started: began }); }
    });
    link.init('aurel');
  });

  expect(checkpoints.map((c) => c.tick)).toEqual(Array.from({ length: 12 }, (_, i) => (i + 1) * 120));
  for (const { ui, worker } of checkpoints) expect(ui).toBe(worker);
  // It ran at 20x, not as fast as it could.
  expect(performance.now() - started).toBeGreaterThan(17_500);

  // The same commands at the ticks the worker reported give the same island here, without the worker.
  const [, , , , dockTick] = applied;
  const headless = createVillage('aurel');
  const log = [1, 2, 3, 4].map((r, i) => ({
    tick: headless.tick, command: { type: 'PlacePath' as const, seq: i + 1, tick: headless.tick, edge: [at(0, r), at(0, r + 1)] as const, edgeRevision: 0 },
  }));
  runUntil(headless, [...log, {
    tick: dockTick as typeof headless.tick,
    command: { type: 'PlaceBuilding', seq: 5, tick: headless.tick, recipe: 'dock', tileId: at(0, 5), tileRevision: 0 },
  }], year, citizenRules);
  expect(headless.buildings.some((b) => b.type === 'dock')).toBe(true);
  expect(stateHash(headless)).toBe(hash);
});

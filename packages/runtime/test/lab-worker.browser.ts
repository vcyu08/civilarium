import { expect, test } from 'vitest';
import { openLab, openSimulation } from '../messages.ts';
import type { LabResponse, Response, SaveEntry, SimLink } from '../messages.ts';

// Phase 7 Task 3: forecasts run in their own worker, reading the game's saves, while play goes on at full speed.

/** Starts a game at 20x and resolves with its link once it has a stored save to forecast from. */
function gameWithSave(database: string): Promise<{ link: SimLink; entry: SaveEntry }> {
  return new Promise((resolve, reject) => {
    const link = openSimulation((packet: Response) => {
      if (packet.type === 'Fault' && packet.fatal) { reject(new Error(packet.message)); return; }
      if (packet.type === 'FullState') link.setSpeed(20);
      if (packet.type === 'Delta' && packet.hash !== undefined) link.listSaves();
      if (packet.type === 'Saves') {
        const [entry] = packet.entries;
        if (entry) resolve({ link, entry });
      }
    }, database);
    link.init('aurel');
  });
}

test('a forecast runs in the lab worker while the game keeps playing, with Progress after each chunk', { timeout: 120_000 }, async () => {
  const database = `lab-${crypto.randomUUID()}`;
  const { link, entry } = await gameWithSave(database);
  const startTick = link.world?.tick ?? 0;
  const seen: LabResponse[] = [];
  const ticksAtProgress: number[] = [];
  const lab = openLab((packet) => {
    seen.push(packet);
    if (packet.type === 'Progress') ticksAtProgress.push(link.world?.tick ?? 0);
  }, database);
  lab.send({ type: 'Forecast', jobId: 1, place: { branchId: entry.branchId, slot: entry.slot }, plans: ['hold-course', 'dock-first'], paths: 20, years: 1, forecastNumber: 1 });
  await expect.poll(() => seen.at(-1)?.type, { timeout: 100_000, interval: 200 }).toMatch(/^(Forecast|Fault)$/);
  lab.close();
  link.close();
  const result = seen.at(-1);
  if (result?.type !== 'Forecast') throw new Error(result?.type === 'Fault' ? result.message : 'no result');
  expect(seen.filter((p) => p.type === 'Progress').map((p) => p.type === 'Progress' && p.done)).toEqual([10, 20]);
  expect(result.run.outcomes).toHaveLength(40);
  expect(result.run.elapsedMs).toBeGreaterThan(0);
  // The game moved on while the lab worked.
  expect(ticksAtProgress.at(-1) ?? 0).toBeGreaterThan(startTick);
});

test('a canceled forecast stops at a chunk boundary, keeps whole pairs and leaves the save as it was', { timeout: 120_000 }, async () => {
  const database = `lab-${crypto.randomUUID()}`;
  const { link, entry } = await gameWithSave(database);
  link.pause();
  const place = { branchId: entry.branchId, slot: entry.slot };
  const seen: LabResponse[] = [];
  const lab = openLab((packet) => {
    seen.push(packet);
    if (packet.type === 'Progress' && !packet.canceled) lab.send({ type: 'CancelJob', jobId: 2 });
  }, database);
  lab.send({ type: 'Forecast', jobId: 2, place, plans: ['hold-course', 'farm-first'], paths: 50, years: 1, forecastNumber: 1 });
  await expect.poll(() => seen.at(-1)?.type, { timeout: 100_000, interval: 200 }).toMatch(/^(Forecast|Fault)$/);
  lab.close();
  const result = seen.at(-1);
  if (result?.type !== 'Forecast') throw new Error(result?.type === 'Fault' ? result.message : 'no result');
  // The cancel crosses to the worker while its next chunk may already be running, so it stops at a later boundary.
  const { done } = result.run;
  expect(done % 10).toBe(0);
  expect(done).toBeGreaterThanOrEqual(10);
  expect(done).toBeLessThan(50);
  expect(result.run.outcomes).toHaveLength(done * 2);
  expect(result.run.canceledTrials).toBe((50 - done) * 2);
  // The save the forecast read is still the one the game listed.
  link.listSaves();
  await expect.poll(() => link.saves?.find((e) => e.branchId === place.branchId && e.slot === place.slot)?.tick).toBe(entry.tick);
  link.close();
});

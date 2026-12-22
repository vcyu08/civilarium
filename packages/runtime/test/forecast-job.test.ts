import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import { createVillage, runUntil, rulesVersion } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { forecastSeed, horizonTick } from '@civilarium/lab';
import { runForecastJob } from '../forecast-job.ts';
import type { LabResponse } from '../lab-protocol.ts';
import { makeSave, SaveFile } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';

// Phase 7 Task 3: the exact reference runner as a job. It reads one save and never writes; it yields after each
// chunk, so a CancelJob is seen before the next; a canceled forecast keeps only whole pairs.

async function shelfWithSave() {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  const world = createVillage('aurel');
  runUntil(world, [], tick(330 * TICKS_PER_DAY), citizenRules);
  const save = makeSave(world, 0, undefined, 'Before the drought');
  await file.write(0, [], save);
  const place = { branchId: 'main', slot: (await shelf.read()).saves[0]?.slot ?? -1 };
  return { shelf, file, save, place };
}

test('a forecast posts Progress after each chunk, then its result with seed, method, version and elapsed time', { timeout: 120_000 }, async () => {
  const { file, save, place } = await shelfWithSave();
  const seen: LabResponse[] = [];
  let clock = 1000;
  await runForecastJob(file, { type: 'Forecast', jobId: 4, place, plans: ['hold-course', 'dock-first'], paths: 12, years: 1, forecastNumber: 1 },
    (r) => { seen.push(structuredClone(r)); }, () => false, () => (clock += 250));
  expect(seen.filter((r) => r.type === 'Progress')).toEqual([
    { type: 'Progress', jobId: 4, done: 10, total: 12 }, { type: 'Progress', jobId: 4, done: 12, total: 12 },
  ]);
  const result = seen.at(-1);
  if (result?.type !== 'Forecast') throw new Error('no result');
  expect(result.run).toMatchObject({
    jobId: 4, place, seed: forecastSeed(save.checksum, 1), method: 'exact', rulesVersion, paths: 12, years: 1, done: 12, canceledTrials: 0,
    until: horizonTick(save.tick, 1),
  });
  expect(result.run.plans.map((p) => p.name)).toEqual(['hold-course', 'dock-first']);
  expect(result.run.outcomes).toHaveLength(24);
  expect(result.run.elapsedMs).toBeGreaterThan(0);
});

test('canceling after the first chunk keeps its whole pairs, counts the rest canceled, and leaves the save as it was', { timeout: 120_000 }, async () => {
  const { shelf, file, place } = await shelfWithSave();
  const before = JSON.stringify(await shelf.read());
  const seen: LabResponse[] = [];
  let canceled = false;
  await runForecastJob(file, { type: 'Forecast', jobId: 5, place, plans: ['hold-course', 'farm-first'], paths: 30, years: 1, forecastNumber: 2 },
    (r) => { seen.push(r); if (r.type === 'Progress') canceled = true; }, () => canceled, () => 0);
  expect(seen.filter((r) => r.type === 'Progress')).toEqual([
    { type: 'Progress', jobId: 5, done: 10, total: 30 }, { type: 'Progress', jobId: 5, done: 10, total: 30, canceled: true },
  ]);
  const result = seen.at(-1);
  if (result?.type !== 'Forecast') throw new Error('no result');
  expect(result.run.done).toBe(10);
  expect(result.run.outcomes).toHaveLength(20);
  expect(result.run.canceledTrials).toBe(40);
  expect(JSON.stringify(await shelf.read())).toBe(before);
});

test('the same request gives the same outcomes', { timeout: 120_000 }, async () => {
  const { file, place } = await shelfWithSave();
  const outcomes = async () => {
    let last: LabResponse | null = null;
    await runForecastJob(file, { type: 'Forecast', jobId: 1, place, plans: ['school-first'], paths: 3, years: 1, forecastNumber: 7 },
      (r) => { last = r; }, () => false, () => 0);
    return last;
  };
  const a = await outcomes();
  const b = await outcomes();
  expect(JSON.stringify(b)).toBe(JSON.stringify(a));
});

test('a missing save or an impossible request is a fault for that job only', async () => {
  const { file, place } = await shelfWithSave();
  const seen: LabResponse[] = [];
  await runForecastJob(file, { type: 'Forecast', jobId: 9, place: { branchId: 'main', slot: 77 }, plans: ['hold-course'], paths: 10, years: 1, forecastNumber: 1 },
    (r) => { seen.push(r); }, () => false, () => 0);
  await runForecastJob(file, { type: 'Forecast', jobId: 10, place, plans: [], paths: 10, years: 1, forecastNumber: 1 },
    (r) => { seen.push(r); }, () => false, () => 0);
  expect(seen.map((r) => [r.type, 'jobId' in r ? r.jobId : null])).toEqual([['Fault', 9], ['Fault', 10]]);
});

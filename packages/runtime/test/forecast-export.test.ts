import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import { canonicalText, createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { forecastFile, parseForecastFile, rerunRequest } from '../forecast-export.ts';
import { runForecastJob } from '../forecast-job.ts';
import type { ForecastRun, LabRequest, LabResponse } from '../lab-protocol.ts';
import { makeSave, SaveFile } from '../saves.ts';
import { MemoryShelf } from '../shelf.ts';

// Phase 7 Task 10 (decision 6): a forecast exports to a local file, and re-running it from that file's seed gives the
// same results.

async function setUp() {
  const shelf = new MemoryShelf();
  const file = new SaveFile(shelf);
  const world = createVillage('aurel');
  runUntil(world, [], tick(330 * TICKS_PER_DAY), citizenRules);
  await file.write(0, [], makeSave(world, 0, undefined, 'Before the drought'));
  const slot = (await shelf.read()).saves[0]?.slot ?? -1;
  return { file, place: { branchId: 'main', slot } };
}
async function run(file: SaveFile, request: Extract<LabRequest, { type: 'Forecast' }>, cancelAfter = Infinity): Promise<ForecastRun> {
  let result: ForecastRun | null = null;
  let chunks = 0;
  await runForecastJob(file, request, (r: LabResponse) => {
    if (r.type === 'Forecast') result = r.run;
    if (r.type === 'Progress' && !r.canceled) chunks += 1;
    if (r.type === 'Fault') throw new Error(r.message);
  }, () => chunks >= cancelAfter, () => 0);
  if (!result) throw new Error('no result');
  return result;
}

test('an exported forecast re-runs from its seed to identical results', { timeout: 120_000 }, async () => {
  const { file, place } = await setUp();
  const first = await run(file, { type: 'Forecast', jobId: 3, place, plans: ['hold-course', 'dock-first'], paths: 12, years: 1, forecastNumber: 2 });
  const { fileName, text } = forecastFile(first, 'Before the drought, Day 330');
  expect(fileName).toBe('civilarium-forecast-main-100-2.json');
  const parsed = parseForecastFile(text);
  if (!parsed.ok) throw new Error(parsed.problem);
  expect(parsed.run).toEqual(first);
  const again = await run(file, rerunRequest(parsed.run, 9));
  expect(again.seed).toBe(first.seed);
  expect(again.plans).toEqual(first.plans);
  expect(canonicalText(again.outcomes)).toBe(canonicalText(first.outcomes));
});

test('a canceled forecast re-runs the whole pairs it kept', { timeout: 120_000 }, async () => {
  const { file, place } = await setUp();
  const first = await run(file, { type: 'Forecast', jobId: 1, place, plans: ['school-first'], paths: 30, years: 1, forecastNumber: 1 }, 1);
  expect(first.done).toBe(10);
  const parsed = parseForecastFile(forecastFile(first, 'x').text);
  if (!parsed.ok) throw new Error(parsed.problem);
  const again = await run(file, rerunRequest(parsed.run, 2));
  expect(again.done).toBe(10);
  expect(canonicalText(again.outcomes)).toBe(canonicalText(first.outcomes));
});

test('a file that is not a forecast, or from another format version, is refused', () => {
  expect(parseForecastFile('{"format":"civilarium-save"}')).toEqual({ ok: false, problem: 'not a Civilarium forecast' });
  expect(parseForecastFile('{"format":"civilarium-forecast","version":2}')).toEqual({ ok: false, problem: 'forecast format 2 is newer than this game reads' });
  expect(parseForecastFile('nonsense')).toEqual({ ok: false, problem: 'not a Civilarium forecast' });
});

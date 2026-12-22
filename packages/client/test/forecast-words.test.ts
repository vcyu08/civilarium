import { expect, test } from 'vitest';
import type { ForecastRun, TrialOutcome } from '@civilarium/runtime/messages';
import { forecastReport, HORIZONS, PATHS, PLAN_NAMES } from '../forecast-words.ts';

// Phase 7 Task 7 (decisions 3 and 5, GDD "Compare two futures" step 5): what a forecast shows, in words.

const trial = (index: number, plan: number, population: number, missedFood: number): TrialOutcome => ({
  index, plan, food: 900, water: 1000, timber: 5_000_000, population, knowledge: 12_000, missedFood, extinct: population === 0,
});
const run = (over: Partial<ForecastRun> = {}): ForecastRun => ({
  jobId: 1, place: { branchId: 'main', slot: 100 }, forecastNumber: 1, seed: 'forecast:ab:1', method: 'exact', rulesVersion: 'phase-6.1',
  plans: [{ name: 'hold-course', hash: 'h1' }], paths: 4, years: 10, until: 0 as never, done: 4, canceledTrials: 0, elapsedMs: 53_807,
  outcomes: [trial(0, 0, 20, 0), trial(1, 0, 0, 9000), trial(2, 0, 30, 500), trial(3, 0, 25, 0)],
  ...over,
});

test('only the exact presets can be chosen; the rest say why not, and long horizons are exploratory', () => {
  expect(PATHS.filter((p) => p.ready).map((p) => p.paths)).toEqual([100]);
  expect(PATHS.find((p) => p.paths === 1000)?.why).toBe('needs the approximate model, not yet calibrated');
  expect(HORIZONS.filter((h) => h.ready).map((h) => h.years)).toEqual([10, 25]);
  expect(HORIZONS.find((h) => h.years === 25)?.label).toBe('25 years (exploratory)');
  expect(PLAN_NAMES['as-branch']).toBe('As this branch did');
});

test('a report gives sample size, horizon, uncertainty and the share that missed meals, with seed, method and time', () => {
  const report = forecastReport(run(), 'Before the drought, Day 330');
  if (!report) throw new Error('no report');
  expect(report.title).toBe('Hold course: 4 paths over 10 years from Before the drought, Day 330');
  expect(report.facts).toEqual([
    'Seed forecast:ab:1. Exact method, rules phase-6.1.', '4 of 4 paths run, none canceled, in 54 seconds.',
  ]);
  expect(report.headline).toBe('2 of 4 paths missed meals: 50% (95% interval 15–85%). 1 of 4 died out: 25% (95% interval 5–70%).');
  expect(report.rows.map((r) => r.measure)).toEqual(['Population', 'Food coverage', 'Water coverage', 'Timber', 'Knowledge', 'Food missed']);
  // Sorted [0, 20, 25, 30]: p10 at 0.3 is 0 + 0.3 x 20, p50 at 1.5 is 22.5, p90 at 2.7 is 25 + 0.7 x 5.
  expect(report.rows[0]).toEqual({ measure: 'Population', cells: ['6', '22.5', '28.5'], note: '4 paths' });
  expect(report.rows[1]).toEqual({ measure: 'Food coverage', cells: ['90%', '90%', '90%'], note: 'survivors only, 3 paths' });
  expect(report.exploratory).toBe(false);
  expect(report.paired).toBeNull();
});

test('a canceled forecast says what it covers', () => {
  const report = forecastReport(run({ paths: 100, done: 4, canceledTrials: 96 }), 'Day 31');
  expect(report?.facts[1]).toBe('Canceled: 4 of 100 paths run, 96 trials not run. These results cover 4 paths only.');
});

test('two plans: each summarized, then the paired change, path by path on the same weather', () => {
  const outcomes = [trial(0, 0, 20, 0), trial(0, 1, 26, 0), trial(1, 0, 10, 100), trial(1, 1, 12, 0)];
  const report = forecastReport(run({ plans: [{ name: 'hold-course', hash: 'a' }, { name: 'dock-first', hash: 'b' }], paths: 2, done: 2, outcomes, years: 25 }), 'Day 330');
  if (!report) throw new Error('no report');
  expect(report.title).toBe('Hold course against Dock first: 2 paths over 25 years from Day 330');
  expect(report.exploratory).toBe(true);
  expect(report.plans.map((p) => p.name)).toEqual(['Hold course', 'Dock first']);
  expect(report.paired?.caption).toBe('Dock first less Hold course, trial by trial on the same weather and events (2 pairs).');
  expect(report.paired?.rows[0]).toEqual({ measure: 'Population', cells: ['+2.4', '+4', '+5.6'], note: '2 pairs' });
});

test('a forecast canceled before any path finished has no report, only what happened', () => {
  expect(forecastReport(run({ paths: 100, done: 0, canceledTrials: 100, outcomes: [] }), 'Day 31')).toBeNull();
});

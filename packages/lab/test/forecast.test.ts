import { expect, test } from 'vitest';
import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, population, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { CHUNK, Forecast, horizonTick } from '../forecast.ts';
import { holdCourse, scripted } from '../plans.ts';
import { runTrial } from '../trial.ts';

// Phase 7 Task 3 (decisions 3-5, TDD M11 steps 2-3 and 6): exact trials in chunks, paired by trial index.

let saved: World | null = null;
const before = (): World => {
  if (!saved) { saved = createVillage('aurel'); runUntil(saved, [], tick(330 * TICKS_PER_DAY), citizenRules); }
  return saved;
};

test('a horizon is whole years of twelve 30-day months from the save', () => {
  expect(horizonTick(tick(1320), 10)).toBe(1320 + 10 * 360 * TICKS_PER_DAY);
});

test('each chunk runs ten trial indices under every plan, and outcomes come paired in index order', { timeout: 120_000 }, () => {
  const forecast = new Forecast(before(), { seed: 'forecast:t:1', plans: [holdCourse, scripted('dock-first')], paths: 12, until: tick(400 * TICKS_PER_DAY) });
  expect(CHUNK).toBe(10);
  expect(forecast.done).toBe(0);
  forecast.runChunk();
  expect(forecast.done).toBe(10);
  forecast.runChunk();
  expect(forecast.done).toBe(12);
  expect(forecast.finished).toBe(true);
  const outcomes = forecast.outcomes();
  expect(outcomes.map((o) => [o.index, o.plan])).toEqual(Array.from({ length: 12 }, (_, i) => [[i, 0], [i, 1]]).flat());
  // Trial 3 under hold-course is exactly runTrial's world, measured.
  const three = runTrial(before(), 'forecast:t:1', 3, tick(400 * TICKS_PER_DAY), holdCourse);
  expect(outcomes[6]).toMatchObject({ index: 3, plan: 0, population: population(three) });
});

test('outcomes measure the horizon day and everything missed since the save', { timeout: 60_000 }, () => {
  const forecast = new Forecast(before(), { seed: 'forecast:t:2', plans: [holdCourse], paths: 1, until: tick(451 * TICKS_PER_DAY) });
  forecast.runChunk();
  const [outcome] = forecast.outcomes();
  // A passive village misses meals in the dry season (TDD section 11).
  expect(outcome?.missedFood).toBeGreaterThan(0);
  expect(outcome?.extinct).toBe(outcome?.population === 0);
  expect(Object.keys(outcome ?? {}).sort()).toEqual(['extinct', 'food', 'index', 'knowledge', 'missedFood', 'plan', 'population', 'timber', 'water']);
});

test('the save is never changed by a forecast', { timeout: 60_000 }, () => {
  const hash = stateHash(before());
  const forecast = new Forecast(before(), { seed: 'forecast:t:3', plans: [holdCourse], paths: 3, until: tick(360 * TICKS_PER_DAY) });
  while (!forecast.finished) forecast.runChunk();
  expect(stateHash(before())).toBe(hash);
});

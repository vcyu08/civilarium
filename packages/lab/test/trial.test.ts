import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, randomFraction, runUntil, stateHash, streams } from '@civilarium/sim-core';
import { drawKey } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { holdCourse } from '../plans.ts';
import { forecastSeed, runTrial, trialSeed, trialWorld } from '../trial.ts';

// Phase 7 Task 1 (decision 1, TDD M11): a trial's draws come from a trial key made from the forecast seed and the
// trial index, used in place of the world's seed from the save onward. The live future is never read or changed.

const DAY = 4;
let saved: World | null = null;
/** Aurel at day 330, before the dry season, as Before the drought is. Shared, so it must never change. */
const before = (): World => {
  if (!saved) {
    saved = createVillage('aurel');
    runUntil(saved, [], tick(330 * DAY), citizenRules);
  }
  return saved;
};
const HORIZON = tick(480 * DAY);

test('a forecast seed comes from the save hash and the forecast number; a trial seed adds its index', () => {
  expect(forecastSeed('ab12', 1)).toBe('forecast:ab12:1');
  expect(forecastSeed('ab12', 2)).not.toBe(forecastSeed('ab12', 1));
  expect(trialSeed(forecastSeed('ab12', 1), 0)).toBe('forecast:ab12:1#trial:0');
});

test('a trial world is a copy keyed by its trial; the save itself is untouched', () => {
  const save = before();
  const hash = stateHash(save);
  const trial = trialWorld(save, 'forecast:x:1', 3);
  expect(trial.drawSeed).toBe('forecast:x:1#trial:3');
  expect(trial.seed).toBe(save.seed);
  expect('drawSeed' in save).toBe(false);
  trial.citizens.length = 0;
  expect(stateHash(save)).toBe(hash);
});

test('draws follow the trial key, not the world seed', () => {
  const save = before();
  const trial = trialWorld(save, 'forecast:x:1', 0);
  const draw = (w: World) => randomFraction(drawKey(w), streams.events, w.tick, 0, 0);
  expect(draw(trial)).not.toBe(draw(save));
  expect(drawKey(save)).toEqual(drawKey({ seed: save.seed }));
});

test('the same seed and index give the same path; different indices give different paths', { timeout: 60_000 }, () => {
  const save = before();
  const seed = forecastSeed(stateHash(save), 1);
  const a = stateHash(runTrial(save, seed, 0, HORIZON, holdCourse));
  const b = stateHash(runTrial(save, seed, 0, HORIZON, holdCourse));
  expect(b).toBe(a);
  const others = [1, 2, 3].map((index) => stateHash(runTrial(save, seed, index, HORIZON, holdCourse)));
  expect(new Set([a, ...others]).size).toBe(4);
});

test('a forecast leaves the live game exactly as it was, now and in its next draws', { timeout: 60_000 }, () => {
  const live = createVillage('aurel');
  runUntil(live, [], tick(330 * DAY), citizenRules);
  const control = createVillage('aurel');
  runUntil(control, [], tick(330 * DAY), citizenRules);
  const hash = stateHash(live);
  for (const index of [0, 1]) runTrial(live, forecastSeed(hash, 1), index, HORIZON, holdCourse);
  expect(stateHash(live)).toBe(hash);
  runUntil(live, [], HORIZON, citizenRules);
  runUntil(control, [], HORIZON, citizenRules);
  expect(stateHash(live)).toBe(stateHash(control));
});

// TDD section 03: every engine must agree. This file also runs in Chromium, Firefox and WebKit (vitest.browser.config).
// The hash was computed once in Node; it changes only with the rules version, like the release fixtures'.
test('a trial ends in the same state on every engine', { timeout: 60_000 }, () => {
  const save = before();
  const end = runTrial(save, 'forecast:engines:1', 7, HORIZON, holdCourse);
  expect(stateHash(end)).toBe(PINNED);
});
// Re-pinned for Civilarium 1.1 decision 2 (approved): deaths and departures now record their cause. The one record
// that changed is an illness death, which gained `crowded: 0`; without the new fields the end state hashes to the old
// pin, bc7a4f62cc48162d8f8da26edaa33774b4fc924b1d2c0173309b4b9003a27801.
// Re-pinned for Civilarium 1.3 (approved 2026-12-26): only the stored rules hash moved; with the old one stored, the
// end state is the old 8ff83c3d… exactly.
const PINNED = '248eed3a179ba5a91893b79f8aac02280c79de5d9b667b59e867aaa711e9f537';

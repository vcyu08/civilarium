import type { Command, CommandRefusal, Tick, World } from '@civilarium/contracts';
import { runUntil } from '@civilarium/sim-core';
import type { Rules } from '@civilarium/sim-core';

// Phase 7 Task 1 (decision 1, TDD section 09 M11): "A paired comparison uses the same trial index and exogenous random
// keys for every policy … Never inspect the live future random stream."

/** A forecast's seed: the save's hash and the forecast's number in that save, never anything from the live game. */
export const forecastSeed = (saveHash: string, forecastNumber: number): string => `forecast:${saveHash}:${forecastNumber}`;

/** TDD M11 step 2: "Derive trial key from forecast seed and index." Every plan of play with this index shares it. */
export const trialSeed = (forecast: string, index: number): string => `${forecast}#trial:${index}`;

/**
 * A copy of the save whose every draw comes from the trial's key. The copy shares nothing with the save, so nothing
 * a trial does can reach it. World state holds only text, booleans, null and safe integers (TDD section 10), so a
 * JSON round trip copies it exactly.
 */
export function trialWorld(save: World, forecast: string, index: number): World {
  const copy = JSON.parse(JSON.stringify(save)) as World;
  return { ...copy, drawSeed: trialSeed(forecast, index) };
}

/** Runs one trial from the save to `until`, holding course: no new commands (Task 2 adds plans of play). */
export function runTrial(save: World, forecast: string, index: number, until: Tick, rules: Rules<Command, CommandRefusal>): World {
  const world = trialWorld(save, forecast, index);
  runUntil(world, [], until, rules);
  return world;
}

import { DAYS_PER_MONTH, tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Tick, World } from '@civilarium/contracts';
import { dailySeries, population } from '@civilarium/sim-core';
import type { Plan } from './plans.ts';
import { runTrial } from './trial.ts';

// Phase 7 Task 3 (decisions 3-5, TDD section 09 M11): exact trials, run a chunk at a time and paired by trial index.

/** TDD M11 step 6: "Allow cancellation after each chunk." Ten trial indices, under every plan, make one chunk. */
export const CHUNK = 10;

/** GDD section 02: twelve 30-day months make a year. */
const DAYS_PER_YEAR = 12 * DAYS_PER_MONTH;
export const horizonTick = (from: Tick, years: number): Tick => tick(from + years * DAYS_PER_YEAR * TICKS_PER_DAY);

/** What one trial reached at the horizon (decision 5). Coverage is in thousandths; stocks and shortfall in milliunits. */
export interface TrialOutcome {
  readonly index: number;
  /** The plan's place in the forecast: 0, or 1 for the second plan of a paired comparison. */
  readonly plan: number;
  readonly food: number;
  readonly water: number;
  readonly timber: number;
  readonly population: number;
  readonly knowledge: number;
  /** Food unmet from the save to the horizon. Above zero means the path missed meals. */
  readonly missedFood: number;
  /** TDD M11 step 3: "Stop at extinction and carry zero population forward." */
  readonly extinct: boolean;
}

export interface ForecastSpec {
  readonly seed: string;
  /** One plan, or two for a paired comparison. */
  readonly plans: readonly Plan[];
  readonly paths: number;
  readonly until: Tick;
}

/** Reads a trial's end the same way "Compare two futures" reads a branch (Phase 6 decision 3). */
function measure(world: World, from: Tick, index: number, plan: number): TrialOutcome {
  const day = Math.floor(world.tick / TICKS_PER_DAY);
  const point = dailySeries(world, day, day).at(-1);
  if (!point) throw new Error(`trial ${index} closed no day`);
  const missedFood = world.shortages.filter((s) => s.commodity === 'food' && s.tick >= from).reduce((sum, s) => sum + s.quantity, 0);
  const living = population(world);
  return { index, plan, food: point.food, water: point.water, timber: point.timber, population: living, knowledge: point.knowledge, missedFood, extinct: living === 0 };
}

/**
 * A forecast from one save. Each call to runChunk runs the next ten trial indices under every plan, so a chunk always
 * ends with whole pairs. Nothing here reads a clock or the live game: the same save and spec give the same outcomes.
 */
export class Forecast {
  readonly #save: World;
  readonly #spec: ForecastSpec;
  readonly #outcomes: TrialOutcome[] = [];
  #done = 0;

  constructor(save: World, spec: ForecastSpec) {
    if (spec.plans.length < 1 || spec.plans.length > 2) throw new RangeError('a forecast follows one plan or compares two');
    if (spec.until <= save.tick) throw new RangeError('the horizon must lie after the save');
    this.#save = save;
    this.#spec = spec;
  }

  /** Trial indices finished under every plan. */
  get done(): number { return this.#done; }
  get finished(): boolean { return this.#done >= this.#spec.paths; }

  runChunk(): void {
    const end = Math.min(this.#done + CHUNK, this.#spec.paths);
    for (let index = this.#done; index < end; index += 1) {
      this.#spec.plans.forEach((plan, place) => {
        const world = runTrial(this.#save, this.#spec.seed, index, this.#spec.until, plan);
        this.#outcomes.push(measure(world, this.#save.tick, index, place));
      });
    }
    this.#done = end;
  }

  /** Every finished trial, by index and then plan. */
  outcomes(): readonly TrialOutcome[] { return [...this.#outcomes]; }
}

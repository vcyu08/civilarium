import { drySeason, workday } from '@civilarium/content';
import type { Recipe } from '@civilarium/content';
import { milliunits, safeInteger } from '@civilarium/contracts';
import type { GameDay, Milliunits } from '@civilarium/contracts';
import { pow } from './math.ts';

/** Labor is rounded to millionths and weather counts in thousandths, so a remainder counts billionths of a milliunit. */
const LABOR_SCALE = 1_000_000;
const WEATHER_SCALE = 1000;
const REMAINDER_SCALE = LABOR_SCALE * WEATHER_SCALE;

/**
 * Labor counts skill × ramp × work-minutes, all three whole numbers with skill and ramp in thousandths (M14, M05),
 * so a building's labor sums exactly and is divided only once.
 */
export const LABOR_PER_MINUTE = 1_000_000;
const FULL_DAY = workday.workMinutes * LABOR_PER_MINUTE;

/**
 * M02's (L/L0)^b, where L is effective worker-days (M14). A flat recipe has no curve, so it loses output in step
 * with its workers' average share.
 */
function laborFactor(recipe: Recipe, workers: number, labor: number): number {
  if (recipe.laborExponent === undefined) return workers >= recipe.jobs ? labor / (recipe.jobs * FULL_DAY) : 0;
  const workerDays = labor / FULL_DAY;
  return workerDays === 0 ? 0 : pow(workerDays / recipe.jobs, recipe.laborExponent);
}

export const isDry = (day: GameDay): boolean => day >= drySeason.firstDay && day <= drySeason.lastDay;

function weather(recipe: Recipe, day: GameDay): number {
  return isDry(day) ? recipe.dryYield ?? WEATHER_SCALE : WEATHER_SCALE;
}

export interface Output {
  readonly quantity: Milliunits;
  readonly remainder: number;
}

/**
 * One day's output, floored to milliunits with the rest carried forward (TDD section 03). The labor factor
 * becomes an integer before weather applies, because 24 * 0.6 in floating point falls just short of 14.4.
 */
export function dailyOutput(
  recipe: Recipe, workers: number, day: GameDay, carried: number, labor = workers * FULL_DAY,
): Output {
  const labored = Math.floor(recipe.quantity * LABOR_SCALE * laborFactor(recipe, workers, labor));
  const total = safeInteger(labored * weather(recipe, day) + carried, 'daily output', 0);
  const remainder = total % REMAINDER_SCALE;
  return { quantity: milliunits((total - remainder) / REMAINDER_SCALE), remainder };
}

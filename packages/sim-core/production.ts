import { drySeason } from '@civilarium/content';
import type { Recipe } from '@civilarium/content';
import { milliunits, safeInteger } from '@civilarium/contracts';
import type { GameDay, Milliunits } from '@civilarium/contracts';
import { pow } from './math.ts';

/** Labor is rounded to millionths and weather counts in thousandths, so a remainder counts billionths of a milliunit. */
const LABOR_SCALE = 1_000_000;
const WEATHER_SCALE = 1000;
const REMAINDER_SCALE = LABOR_SCALE * WEATHER_SCALE;

/**
 * M02's (L/L0)^b. PHASE-2: M14 sets L from skills; until then every worker counts as one, so a full farm has L = 4.
 * Commuting shrinks L. A flat recipe has no curve to shrink, so it loses output in step with the commute.
 */
function laborFactor(recipe: Recipe, workers: number, commute: number): number {
  if (recipe.laborExponent === undefined) return workers >= recipe.jobs ? commute : 0;
  const labor = workers * commute;
  return labor === 0 ? 0 : pow(labor / recipe.jobs, recipe.laborExponent);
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
export function dailyOutput(recipe: Recipe, workers: number, day: GameDay, carried: number, commute = 1): Output {
  const labored = Math.floor(recipe.quantity * LABOR_SCALE * laborFactor(recipe, workers, commute));
  const total = safeInteger(labored * weather(recipe, day) + carried, 'daily output', 0);
  const remainder = total % REMAINDER_SCALE;
  return { quantity: milliunits((total - remainder) / REMAINDER_SCALE), remainder };
}

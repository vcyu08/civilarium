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
 * M02's (L/L₀)^β, where L is effective worker-days (M14) and L₀ the recipe's jobs. An exponent of 1 is applied as a
 * plain ratio, so a labor-only recipe stays exact. Capital, resource and energy sit at their reference values in
 * Phase 3 (decisions 2 and 3), so their factors are 1 and are skipped, as the TDD skips zero exponents.
 */
function laborFactor(recipe: Recipe, labor: number): number {
  const ratio = labor / (recipe.jobs * FULL_DAY);
  if (ratio === 0) return 0;
  return recipe.exponents.labor === 1 ? ratio : pow(ratio, recipe.exponents.labor);
}

/** M02's (R/R₀)^γ: 1 at the reference, 0 once nothing is left. */
function resourceFactor(recipe: Recipe, share: number): number {
  if (share >= 1 || recipe.exponents.resource === 0) return 1;
  return share <= 0 ? 0 : pow(share, recipe.exponents.resource);
}

export const isDry = (day: GameDay): boolean => day >= drySeason.firstDay && day <= drySeason.lastDay;
/** The island's dry season, for readers outside the rules (Phase 6 Task 12). */
export const DRY_SEASON: { readonly firstDay: number; readonly lastDay: number } = { firstDay: drySeason.firstDay, lastDay: drySeason.lastDay };

/**
 * M02's A in thousandths: (1 + terrain bonuses) × weather, rounded down once. A river-front farm in the dry season
 * is 1.25 × 0.6 = 0.75 exactly.
 */
/** M02's A in thousandths: (1 + terrain and research bonuses) × weather, then × a workshop's boost (TDD M02). */
function modifier(recipe: Recipe, day: GameDay, bonus: number, boost: number): number {
  const weather = isDry(day) ? recipe.dryYield ?? WEATHER_SCALE : WEATHER_SCALE;
  const a = Math.floor(((WEATHER_SCALE + bonus) * weather) / WEATHER_SCALE);
  return boost === WEATHER_SCALE ? a : Math.floor((a * boost) / WEATHER_SCALE);
}

export interface Output {
  readonly quantity: Milliunits;
  readonly remainder: number;
}

/** M02's terrain bonus for a building, in thousandths: a farm on a river cell earns its recipe's river bonus. */
export function terrainBonus(recipe: Recipe, river: readonly (readonly [number, number])[], tileId: number): number {
  return recipe.riverBonus !== undefined && river.some(([a, b]) => a === tileId || b === tileId) ? recipe.riverBonus : 0;
}

/**
 * M02: Y = Y₀ · A · (L/L₀)^β, one day's output, floored to milliunits with the rest carried forward (TDD section 03). The labor factor
 * becomes an integer before weather applies, because 24 * 0.6 in floating point falls just short of 14.4.
 */
export function dailyOutput(
  recipe: Recipe, workers: number, day: GameDay, carried: number, labor = workers * FULL_DAY, bonus = 0, resource = 1, boost = WEATHER_SCALE,
): Output {
  const labored = Math.floor(recipe.quantity * LABOR_SCALE * laborFactor(recipe, labor) * resourceFactor(recipe, resource));
  const total = safeInteger(labored * modifier(recipe, day, bonus, boost) + carried, 'daily output', 0);
  const remainder = total % REMAINDER_SCALE;
  return { quantity: milliunits((total - remainder) / REMAINDER_SCALE), remainder };
}

import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World, WorldView } from '@civilarium/contracts';
import { clinicCovered, ILLNESS, livingCitizens, randomFraction, seedKey, streams, activeEffects } from '@civilarium/sim-core';
import { die } from './death.ts';

// M15 illness. Draws are keyed by seed, the illness stream, the tick, the citizen and a draw index (TDD section 03),
// so whether one resident falls ill never depends on anyone else.

/** Draw indexes within the illness stream: one for falling ill at month close, one for dying when it ends. */
export const ONSET_DRAW = 0;
export const DEATH_DRAW = 1;
const PER = 10_000;

export interface MonthConditions {
  readonly waterShort: boolean;
  readonly foodUnmet: boolean;
}

/** M15's monthly chance in ten-thousandths: the base, doubled while water is short, plus the food penalty. */
export const illnessRisk = ({ waterShort, foodUnmet }: MonthConditions): number =>
  ILLNESS.baseRisk * (waterShort ? ILLNESS.waterShortFactor : 1) + (foodUnmet ? ILLNESS.foodUnmetRisk : 0);

/**
 * Trailing 30-day coverage, village-wide, because the hall shares out food and water to everyone alike: below 100%
 * whenever a shortage was recorded in the 30 days up to today.
 */
export function monthConditions(world: WorldView): MonthConditions {
  const today = dayOfTick(world.tick);
  const recent = world.shortages.filter((s) => dayOfTick(s.tick) > today - 30);
  return { waterShort: recent.some((s) => s.commodity === 'water'), foodUnmet: recent.some((s) => s.commodity === 'food') };
}

/** The month's risk, doubled while unmet water's event lasts (GDD section 05, Phase 5 Task 6). */
export function illnessChance(world: WorldView): number {
  const risk = illnessRisk(monthConditions(world));
  const unmet = activeEffects(world, 'unmetWater')[0];
  return unmet ? Math.min(PER, Math.floor((risk * unmet.permille) / 1000)) : risk;
}

const drawn = (world: WorldView, subject: number, draw: number, chance: number): boolean =>
  randomFraction(seedKey(world.seed), streams.illness, world.tick, subject, draw) < chance / PER;

/** A clinic halves the risk above the base 0.01 (TDD M15). */
export const coveredRisk = (chance: number): number => ILLNESS.baseRisk + Math.floor((chance - ILLNESS.baseRisk) / 2);

/**
 * Month close: each living resident not already ill falls ill with the month's risk, or a clinic's halved risk for
 * those it covers, home for the next 10 days.
 */
export function fallIll(world: World): void {
  const chance = illnessChance(world);
  const covered = clinicCovered(world);
  const until = firstTickOfDay(gameDay(dayOfTick(world.tick) + 1 + ILLNESS.days));
  const falling = new Set(livingCitizens(world)
    .filter((c) => c.illnessUntil === null && drawn(world, c.id, ONSET_DRAW, covered.has(c.id) ? coveredRisk(chance) : chance)).map((c) => c.id));
  if (falling.size === 0) return;
  world.citizens = world.citizens.map((c) => (falling.has(c.id) ? { ...c, illnessUntil: until } : c));
}

/** Dawn: an illness that ends today ends in recovery, or in death with chance 0.02. Run before places are filled. */
export function endIllness(world: World): void {
  const ending = livingCitizens(world).filter((c) => c.illnessUntil !== null && c.illnessUntil <= world.tick);
  for (const c of ending) {
    if (drawn(world, c.id, DEATH_DRAW, ILLNESS.deathChance)) die(world, c.id, 'illness');
    else world.citizens = world.citizens.map((other) => (other.id === c.id ? { ...other, illnessUntil: null } : other));
  }
}

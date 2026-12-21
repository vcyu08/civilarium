import { dayOfTick } from '@civilarium/contracts';
import type { BuildingId, Citizen, HouseholdId, World, WorldView } from '@civilarium/contracts';
import {
  ageInYears, bear, beds, dailyNeed, dailySupply, DEMOGRAPHY, exp, freeBeds, livingCitizens, population, randomFraction, seedKey, streams,
} from '@civilarium/sim-core';
import { die } from './death.ts';

// M01 births and deaths. Draws are keyed by seed, the demography stream, the month-close tick, the subject (a
// citizen for a death, a household for a birth) and a draw index (TDD section 03).

export const HAZARD_DRAW = 0;
export const BIRTH_DRAW = 1;
const MONTHS_PER_YEAR = 12;

/** K = min(F/f, W/w, H). */
export function carryingCapacity(world: WorldView): number {
  return Math.min(dailySupply(world, 'food') / dailyNeed.food, dailySupply(world, 'water') / dailyNeed.water, beds(world));
}

/** M01's annual target rP(1 − P/K) for natural change. Zero capacity avoids the division. */
export const annualChange = (people: number, capacity: number): number =>
  (capacity <= 0 ? 0 : DEMOGRAPHY.growthRate * people * (1 - people / capacity));

export interface NaturalRates {
  /** Births a year per resident. */
  readonly birthIntensity: number;
  /** Deaths a year per resident. */
  readonly deathHazard: number;
}

/**
 * With g = r(1 − P/K): birth intensity max(0, d + g) and death hazard max(d, −g). At K = 0 births stop and the
 * hazard stays at d. PHASE-2: M01's shortage mortality at K = 0, and its age and unmet-need effects, wait for numbers.
 */
export function naturalRates(people: number, capacity: number): NaturalRates {
  const d = DEMOGRAPHY.baseDeathHazard;
  if (capacity <= 0) return { birthIntensity: 0, deathHazard: d };
  const g = DEMOGRAPHY.growthRate * (1 - people / capacity);
  return { birthIntensity: Math.max(0, d + g), deathHazard: Math.max(d, -g) };
}

/** An annual hazard h as the chance of the event within one month: 1 − exp(−h/12), with the pinned exp. */
export const monthlyChance = (hazard: number): number => 1 - exp(-hazard / MONTHS_PER_YEAR);

const draw = (world: WorldView, subject: number, index: number): number =>
  randomFraction(seedKey(world.seed), streams.demography, world.tick, subject, index);

/** Living members aged 16 to 45 in ID order, the first two of whom would be a child's parents. */
function parentsIn(world: WorldView, householdId: HouseholdId): readonly Citizen[] {
  const today = dayOfTick(world.tick);
  const { youngest, oldest } = DEMOGRAPHY.parentAges;
  return livingCitizens(world).filter((c) => {
    const age = ageInYears(c, today);
    return c.householdId === householdId && age >= youngest && age <= oldest;
  });
}

/**
 * Each eligible household's chance of a birth this month. The expected births P × monthlyChance(b) are shared by
 * free beds: each house's share goes in equal parts to its households that have a possible parent.
 */
export function birthChances(world: WorldView, birthIntensity: number): ReadonlyMap<HouseholdId, number> {
  const expected = population(world) * monthlyChance(birthIntensity);
  const houses = new Map(world.buildings.filter((b) => b.type === 'house').map((b) => [b.id, b]));
  const eligible = world.households.filter((h) => {
    const house = h.dwellingId === null ? undefined : houses.get(h.dwellingId);
    return house !== undefined && freeBeds(world, house) > 0 && parentsIn(world, h.id).length > 0;
  });
  const sharing = new Map<BuildingId, number>();
  for (const h of eligible) if (h.dwellingId !== null) sharing.set(h.dwellingId, (sharing.get(h.dwellingId) ?? 0) + 1);
  const weightOf = (dwellingId: BuildingId | null): number => {
    const house = dwellingId === null ? undefined : houses.get(dwellingId);
    return house && dwellingId !== null ? freeBeds(world, house) / (sharing.get(dwellingId) ?? 1) : 0;
  };
  const total = eligible.reduce((sum, h) => sum + weightOf(h.dwellingId), 0);
  if (expected <= 0 || total <= 0) return new Map();
  return new Map(eligible.map((h) => [h.id, Math.min(1, (expected * weightOf(h.dwellingId)) / total)]));
}

/** Month close: each living resident dies with the month's chance. */
export function resolveDeaths(world: World, chance: number): void {
  const dying = livingCitizens(world).filter((c) => draw(world, c.id, HAZARD_DRAW) < chance);
  for (const c of dying) die(world, c.id);
}

/** Month close, after deaths: each household draws once, in ID order; a birth needs a bed still free when applied. */
export function resolveBirths(world: World, chances: ReadonlyMap<HouseholdId, number>): void {
  const households = [...world.households].sort((a, b) => a.id - b.id);
  for (const h of households) {
    const chance = chances.get(h.id) ?? 0;
    const parents = parentsIn(world, h.id).slice(0, 2);
    if (chance > 0 && parents.length > 0 && draw(world, h.id, BIRTH_DRAW) < chance) bear(world, h.id, parents.map((p) => p.id));
  }
}

/** M01 at month close: rates from this month's capacity, then deaths, then births (TDD section 03 order). */
export function naturalChange(world: World): void {
  const people = population(world);
  if (people === 0) return;
  const rates = naturalRates(people, carryingCapacity(world));
  resolveDeaths(world, monthlyChance(rates.deathHazard));
  resolveBirths(world, birthChances(world, rates.birthIntensity));
}

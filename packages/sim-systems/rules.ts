import type { Command, CommandRefusal, World } from '@civilarium/contracts';
import { villageRules } from '@civilarium/sim-core';
import type { Rules } from '@civilarium/sim-core';
import { birthChances, monthlyChance, ratesNow, resolveBirths, resolveDeaths } from './demography.ts';
import { endIllness, fallIll } from './illness.ts';
import { resolveArrival, resolveDepartures } from './migration.ts';
import { rampUp } from './ramp.ts';

/**
 * The game's rules: the village's, with the people models of Phase 2 around them (decision 11). The frozen fixtures
 * A02 and A06 keep to the village rules alone, so no draw can change them; those rules keep the Phase 1 arrivals.
 */
export const citizenRules: Rules<Command, CommandRefusal> = {
  ...villageRules,
  dawn: (world: World) => {
    // Illness ends and ramps rise before the village's dawn fills places, so a death's job reopens the same day.
    endIllness(world);
    rampUp(world);
    villageRules.dawn?.(world);
  },
  // M13 migration replaces the village's fixed arrivals. Deaths, departures, births and arrivals resolve in that
  // order (TDD section 03), from rates read first; then this month's illnesses.
  monthClose: (world: World) => {
    const rates = ratesNow(world);
    resolveDeaths(world, monthlyChance(rates.deathHazard));
    resolveDepartures(world);
    resolveBirths(world, birthChances(world, rates.birthIntensity));
    resolveArrival(world);
    fallIll(world);
  },
};

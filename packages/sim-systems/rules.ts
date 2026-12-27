import { coins } from '@civilarium/contracts';
import type { Command, CommandRefusal, World } from '@civilarium/contracts';
import { advanceRival, continueSearch, proposeDevelopment, searchRival, balance, dawnWorks, holdWaterReview, payGrants, planBudgets, TREASURY, villageRules } from '@civilarium/sim-core';
import type { Rules } from '@civilarium/sim-core';
import { birthChances, crowdedBy, monthlyChance, ratesNow, resolveBirths, resolveDeaths } from './demography.ts';
import { record } from './events.ts';
import { endIllness, fallIll } from './illness.ts';
import { reconsiderJobs, seekJobs } from './jobs.ts';
import { standDown } from './crew.ts';
import { resolveArrival, resolveDepartures } from './migration.ts';
import { yearlyMobility } from './mobility.ts';
import { advanceCourses } from './school.ts';
import { rampUp } from './ramp.ts';
import { updateTrust } from './trust.ts';
import { islandEvents, planAnswer } from './island-events.ts';
import { updateVictories } from './victories.ts';
import { recordPolicies } from './chronicle.ts';
import { planDemolish } from './demolition.ts';

/**
 * The game's rules: the village's, with the people models of Phase 2 around them (decision 11). The frozen fixtures
 * A02 and A06 keep to the village rules alone, so no draw can change them; those rules keep the Phase 1 arrivals.
 */
export const citizenRules: Rules<Command, CommandRefusal> = {
  ...villageRules,
  // Phase 4 decisions 7 and 9: answers to island events and demolition belong to the game; the harness has neither.
  plan: (world, command) => {
    if (command.type === 'AnswerEvent') return planAnswer(world, command);
    if (command.type === 'Demolish') return planDemolish(world, command);
    return villageRules.plan(world, command);
  },
  dawn: (world: World) => {
    // Illness ends and ramps rise before idle adults choose, so a death's place is open the same day. M09 choice
    // replaces the village's fixed hiring.
    endIllness(world);
    rampUp(world);
    recordPolicies(world);
    dawnWorks(world);
    // Civilarium 1.3: a crew with nothing to build in a shortage stands down before the idle choose.
    standDown(world);
    seekJobs(world);
  },
  // Phase 8 Task 10: a rival's search runs a fixed slice a tick after the review that starts it.
  everyTick: (world: World) => { continueSearch(world); },
  // M13 migration replaces the village's fixed arrivals. Deaths, departures, births and arrivals resolve in that
  // order (TDD section 03), from rates read first; then this month's illnesses.
  dayClose: (world: World) => {
    villageRules.dayClose?.(world);
    advanceCourses(world);
    updateVictories(world);
  },
  monthClose: (world: World) => {
    // Phase 8 decision 4: the year's water review comes first, so the year's other changes follow its choices.
    holdWaterReview(world);
    advanceRival(world);
    searchRival(world);
    proposeDevelopment(world);
    updateTrust(world);
    const rates = ratesNow(world);
    resolveDeaths(world, monthlyChance(rates.deathHazard), crowdedBy(world));
    resolveDepartures(world);
    resolveBirths(world, birthChances(world, rates.birthIntensity));
    resolveArrival(world);
    reconsiderJobs(world);
    yearlyMobility(world);
    fallIll(world);
    const cut = payGrants(world);
    if (cut.length > 0) record(world, 'grant-cut', cut, { measurements: { owed: coins(world.policy.tuitionGrant), treasury: balance(world, TREASURY, 'coins') } });
    planBudgets(world);
    islandEvents(world);
  },
};

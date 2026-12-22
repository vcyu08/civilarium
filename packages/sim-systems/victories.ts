import { dayOfTick, VICTORIES } from '@civilarium/contracts';
import type { ConditionName, Victory, VictoryState, World, WorldView } from '@civilarium/contracts';
import { adults, balance, dailyNeed, eraOpen, HALL, population, rollingCoverage, VICTORY_TARGETS, stockLevel, STOCKS } from '@civilarium/sim-core';
import { record } from './events.ts';

// Phase 4 Task 8, decision 8: GDD section 05's three victories, checked at day close.

export interface Condition {
  readonly name: ConditionName;
  /** Null when it cannot be measured yet, which never meets the target. */
  readonly value: number | null;
  readonly target: number;
}

export const NO_VICTORY: VictoryState = {
  streaks: { prosperity: 0, stewardship: 0, learning: 0 },
  resets: { prosperity: null, stewardship: null, learning: null },
  won: null,
};

const met = (c: Condition): boolean => c.value !== null && c.value >= c.target;

/**
 * Each victory's conditions, measured now. Employment counts working adults over adults who work or seek work, so
 * students are left out. Food days are the hall's food over the residents' daily need, in thousandths of a day.
 * Stewardship's forest is the stock in thousandths of its opening level, the "initial forest stock" (Phase 5 Task 7).
 */
export function conditionsOf(world: WorldView): Record<Victory, Condition[]> {
  const residents = population(world);
  const grown = adults(world).filter((c) => c.study === null);
  const working = grown.filter((c) => c.workplaceId !== null).length;
  const need = residents * dailyNeed.food;
  const { prosperity, stewardship, learning } = VICTORY_TARGETS;
  return {
    prosperity: [
      { name: 'residents', value: residents, target: prosperity.residents },
      { name: 'foodDays', value: need === 0 ? 0 : Math.floor((balance(world, HALL, 'food') * 1000) / need), target: prosperity.foodDays },
      { name: 'employment', value: grown.length === 0 ? 0 : Math.floor((working * 1000) / grown.length), target: prosperity.employment },
    ],
    stewardship: [
      { name: 'forestStock', value: Math.floor((stockLevel(world, 'forest') * 1000) / STOCKS.forest.opening), target: stewardship.forestStock },
      { name: 'residents', value: residents, target: stewardship.residents },
      { name: 'foodCoverage', value: rollingCoverage(world, 'food'), target: stewardship.foodCoverage },
    ],
    learning: [
      { name: 'discoveries', value: world.discoveries.length, target: learning.discoveries },
      { name: 'graduates', value: world.events.filter((e) => e.kind === 'graduation').length, target: learning.graduates },
      { name: 'waterCoverage', value: rollingCoverage(world, 'water'), target: learning.waterCoverage },
    ],
  };
}

/**
 * One day of streaks. Before Antiquity nothing counts. A victory whose conditions all hold adds a day; one that fails
 * ends its streak at 0 and records the first failed condition. The first streak to reach 360 days wins; later days
 * still count, in free play.
 */
export function stepVictories(state: VictoryState, conditions: Record<Victory, Condition[]>, day: number, antiquity: boolean): VictoryState {
  if (!antiquity) return state;
  let { won } = state;
  const streaks = { ...state.streaks };
  const resets = { ...state.resets };
  for (const victory of VICTORIES) {
    const failed = conditions[victory].find((c) => !met(c));
    if (failed) {
      if (streaks[victory] > 0) resets[victory] = { day, condition: failed.name, value: failed.value, target: failed.target, held: streaks[victory] };
      streaks[victory] = 0;
      continue;
    }
    streaks[victory] += 1;
    if (won === null && streaks[victory] >= VICTORY_TARGETS.holdDays) won = { victory, day };
  }
  return { streaks, resets, won };
}

/** Day close, after settlement and courses (TDD section 03, "update streaks"); a win is recorded once. */
export function updateVictories(world: World): void {
  const before = world.victory.won;
  world.victory = stepVictories(world.victory, conditionsOf(world), dayOfTick(world.tick), eraOpen(world, 'antiquity'));
  const { won } = world.victory;
  if (before === null && won !== null) record(world, 'victory', [], { measurements: { victory: VICTORIES.indexOf(won.victory), day: won.day } });
}

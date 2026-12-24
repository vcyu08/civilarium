import { VICTORIES } from '@civilarium/contracts';
import type { ConditionName, StreakReset, Victory, VictoryState } from '@civilarium/contracts';
import type { VictoryCondition } from '@civilarium/runtime/messages';

// Phase 4 Task 8: the three victories with their streaks, conditions and last resets (GDD section 05: "Show streak
// resets and the exact failed condition").

export const victoryNames: Readonly<Record<Victory, string>> = { prosperity: 'Prosperity', stewardship: 'Stewardship', learning: 'Learning' };

const conditionNames: Readonly<Record<ConditionName, string>> = {
  residents: 'Residents', foodDays: 'Days of food', employment: 'Employment', forestStock: 'Forest stock',
  foodCoverage: 'Food coverage', discoveries: 'Discoveries', graduates: 'Graduates', waterCoverage: 'Water coverage',
};
const shares = new Set<ConditionName>(['employment', 'forestStock', 'foodCoverage', 'waterCoverage']);
const percent = (thousandths: number) => `${(thousandths / 10).toFixed(1)}%`;

/** A condition's value in its own unit: a share as a percentage, food days to a tenth, counts whole. */
export function valueText(name: ConditionName, value: number): string {
  if (shares.has(name)) return percent(value);
  if (name === 'foodDays') return (Math.floor(value / 100) / 10).toFixed(1);
  return String(value);
}

export function conditionText({ name, value, target }: VictoryCondition): string {
  if (value === null) return `${conditionNames[name]}: arrives in a later version, so this cannot be held yet`;
  return `${conditionNames[name]}: ${valueText(name, value)} of ${valueText(name, target)}${value >= target ? ', met' : ''}`;
}

export function resetText(reset: StreakReset): string {
  const what = conditionNames[reset.condition].toLowerCase();
  if (reset.value === null) return `Reset on day ${reset.day}: ${what} cannot be measured yet. It had held ${reset.held} days.`;
  const short = shares.has(reset.condition)
    ? `${((reset.target - reset.value) / 10).toFixed(1)} points`
    : valueText(reset.condition, reset.target - reset.value);
  return `Reset on day ${reset.day}: ${what} was ${valueText(reset.condition, reset.value)}, short of ${valueText(reset.condition, reset.target)} by ${short}. It had held ${reset.held} days.`;
}

/** The heading line for a victory: its streak, or why it is not counting yet, or that it was won. */
export function streakText(victory: Victory, state: VictoryState, antiquity: boolean): string {
  if (state.won?.victory === victory) return `${victoryNames[victory]}: won on day ${state.won.day}. Free play continues.`;
  if (!antiquity) return `${victoryNames[victory]}: counts once Antiquity opens`;
  return `${victoryNames[victory]}: ${state.streaks[victory]} of 360 days`;
}

/**
 * Civilarium 1.1 Task 4 (decision 4): the goal line's words after "Goals". The longest streak leads, ties in GDD
 * order; with none held, the latest reset names its condition. A win leaves free play.
 */
export function goalText(state: VictoryState, antiquity: boolean): string {
  if (state.won) return 'Free play';
  if (!antiquity) return 'open with Antiquity';
  const leader = VICTORIES.reduce((best, v) => (state.streaks[v] > state.streaks[best] ? v : best));
  if (state.streaks[leader] > 0) return `${victoryNames[leader]} ${state.streaks[leader]} of 360 days`;
  const latest = VICTORIES.reduce<Victory | null>((best, v) => {
    const day = state.resets[v]?.day ?? 0;
    return day > 0 && day > (best === null ? 0 : state.resets[best]?.day ?? 0) ? v : best;
  }, null);
  const reset = latest === null ? null : state.resets[latest];
  if (latest === null || !reset) return 'none held yet';
  return `${victoryNames[latest]} reset: ${conditionNames[reset.condition].toLowerCase()} short`;
}

/** Each streak that ended between two states, said once with its failed condition (GDD section 05). */
export function resetNews(before: VictoryState, after: VictoryState): string[] {
  return VICTORIES.flatMap((v) => {
    const reset = after.resets[v];
    return reset && reset.day !== before.resets[v]?.day ? [`${victoryNames[v]}’s streak ended. ${resetText(reset)}`] : [];
  });
}

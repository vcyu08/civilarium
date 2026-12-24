import { expect, test } from 'vitest';
import { conditionText, goalText, resetNews, resetText, streakText } from '../victories.ts';

// Phase 4 Task 8: streaks, conditions and resets, with the exact failed condition and its shortfall.

const state = { streaks: { prosperity: 12, stewardship: 0, learning: 0 }, resets: { prosperity: null, stewardship: null, learning: null }, won: null };

test('conditions read in their own units, and forest stock says it cannot be held yet', () => {
  expect(conditionText({ name: 'residents', value: 24, target: 35 })).toBe('Residents: 24 of 35');
  expect(conditionText({ name: 'foodDays', value: 31_250, target: 30_000 })).toBe('Days of food: 31.2 of 30.0, met');
  expect(conditionText({ name: 'employment', value: 750, target: 800 })).toBe('Employment: 75.0% of 80.0%');
  expect(conditionText({ name: 'forestStock', value: null, target: 800 })).toBe('Forest stock: arrives in a later version, so this cannot be held yet');
});

test('a reset names the failed condition, its shortfall and how long the streak had held', () => {
  expect(resetText({ day: 359, condition: 'employment', value: 750, target: 800, held: 358 }))
    .toBe('Reset on day 359: employment was 75.0%, short of 80.0% by 5.0 points. It had held 358 days.');
  expect(resetText({ day: 400, condition: 'residents', value: 33, target: 35, held: 40 }))
    .toBe('Reset on day 400: residents was 33, short of 35 by 2. It had held 40 days.');
});

test('the streak line counts days, waits for Antiquity, or announces the win', () => {
  expect(streakText('prosperity', state, true)).toBe('Prosperity: 12 of 360 days');
  expect(streakText('learning', state, false)).toBe('Learning: counts once Antiquity opens');
  expect(streakText('prosperity', { ...state, won: { victory: 'prosperity', day: 900 } }, true)).toBe('Prosperity: won on day 900. Free play continues.');
});

// Civilarium 1.1 Task 4 (decision 4): the goal line in the top strip, and a reset said once with its failed condition.

test('the goal line waits for Antiquity, follows the longest streak, and reads free play after a win', () => {
  expect(goalText(state, false)).toBe('open with Antiquity');
  expect(goalText(state, true)).toBe('Prosperity 12 of 360 days');
  expect(goalText({ ...state, streaks: { prosperity: 12, stewardship: 40, learning: 40 } }, true)).toBe('Stewardship 40 of 360 days');
  expect(goalText({ ...state, won: { victory: 'learning', day: 900 } }, true)).toBe('Free play');
});

test('with no streak held, the goal line names the latest reset, or that none is held yet', () => {
  const none = { ...state, streaks: { prosperity: 0, stewardship: 0, learning: 0 } };
  expect(goalText(none, true)).toBe('none held yet');
  const resets = {
    prosperity: { day: 400, condition: 'residents' as const, value: 33, target: 35, held: 40 },
    stewardship: null,
    learning: { day: 410, condition: 'waterCoverage' as const, value: 850, target: 900, held: 3 },
  };
  expect(goalText({ ...none, resets }, true)).toBe('Learning reset: water coverage short');
});

test('a reset is said once, with the condition that failed', () => {
  const reset = { day: 400, condition: 'residents' as const, value: 33, target: 35, held: 40 };
  const after = { ...state, streaks: { prosperity: 0, stewardship: 0, learning: 0 }, resets: { ...state.resets, prosperity: reset } };
  expect(resetNews(state, after)).toEqual(['Prosperity’s streak ended. Reset on day 400: residents was 33, short of 35 by 2. It had held 40 days.']);
  expect(resetNews(after, after)).toEqual([]);
});

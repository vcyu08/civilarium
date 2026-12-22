import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import type { Victory } from '@civilarium/contracts';
import { createVillage, openStocks, population, runUntil } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { citizenRules } from '../rules.ts';
import { conditionsOf, NO_VICTORY, stepVictories } from '../victories.ts';
import type { Condition } from '../victories.ts';

// Phase 4 Task 8, decision 8 (GDD section 05): in Antiquity, hold any one target for 360 consecutive days.

const prosperity = (employment = 900): Condition[] => [
  { name: 'residents', value: 36, target: 35 },
  { name: 'foodDays', value: 31_000, target: 30_000 },
  { name: 'employment', value: employment, target: 800 },
];
const unmet: Condition[] = [{ name: 'residents', value: 0, target: 25 }];
const day = (p: Condition[]): Record<Victory, Condition[]> => ({ prosperity: p, stewardship: unmet, learning: unmet });

test('a scripted island holds Prosperity for 360 days and wins on the 360th', () => {
  let state = NO_VICTORY;
  for (let d = 1; d <= 359; d += 1) state = stepVictories(state, day(prosperity()), d, true);
  expect([state.streaks.prosperity, state.won]).toEqual([359, null]);
  state = stepVictories(state, day(prosperity()), 360, true);
  expect(state.won).toEqual({ victory: 'prosperity', day: 360 });
});

test('failing one condition on day 359 resets the streak to 0, naming the condition and the shortfall', () => {
  let state = NO_VICTORY;
  for (let d = 1; d <= 358; d += 1) state = stepVictories(state, day(prosperity()), d, true);
  state = stepVictories(state, day(prosperity(750)), 359, true);
  expect(state.streaks.prosperity).toBe(0);
  expect(state.resets.prosperity).toEqual({ day: 359, condition: 'employment', value: 750, target: 800, held: 358 });
  expect(state.won).toBeNull();
});

test('nothing counts before Antiquity opens', () => {
  let state = NO_VICTORY;
  for (let d = 1; d <= 400; d += 1) state = stepVictories(state, day(prosperity()), d, false);
  expect([state.streaks.prosperity, state.won]).toEqual([0, null]);
});

// Phase 5 Task 7: Stewardship reads the forest stock, in thousandths of the opening 400 (GDD section 05).
test('the forest condition reads the stock: 320 of the opening 400 is 80%, and a milliunit less is not', () => {
  const forestOf = (level: number) => {
    const world = createVillage('aurel');
    openStocks(world, { forest: level });
    return conditionsOf(world).stewardship.find((c) => c.name === 'forestStock');
  };
  expect(conditionsOf(createVillage('aurel')).stewardship[0]).toEqual({ name: 'forestStock', value: 1000, target: 800 });
  expect(forestOf(units(320))?.value).toBe(800);
  expect(forestOf(units(320) - 1)?.value).toBe(799);
});

const stewardship = (forest = 850): Condition[] => [
  { name: 'forestStock', value: forest, target: 800 },
  { name: 'residents', value: 25, target: 25 },
  { name: 'foodCoverage', value: 990, target: 980 },
];
const stewardshipDay = (s: Condition[]): Record<Victory, Condition[]> => ({ prosperity: unmet, stewardship: s, learning: unmet });

test('a scripted island holds Stewardship for 360 days and wins on the 360th', () => {
  let state = NO_VICTORY;
  for (let d = 1; d <= 359; d += 1) state = stepVictories(state, stewardshipDay(stewardship()), d, true);
  expect([state.streaks.stewardship, state.won]).toEqual([359, null]);
  state = stepVictories(state, stewardshipDay(stewardship()), 360, true);
  expect(state.won).toEqual({ victory: 'stewardship', day: 360 });
});

test('felling below 320 on day 359 resets Stewardship, naming the forest', () => {
  let state = NO_VICTORY;
  for (let d = 1; d <= 358; d += 1) state = stepVictories(state, stewardshipDay(stewardship()), d, true);
  state = stepVictories(state, stewardshipDay(stewardship(797)), 359, true);
  expect(state.streaks.stewardship).toBe(0);
  expect(state.resets.stewardship).toEqual({ day: 359, condition: 'forestStock', value: 797, target: 800, held: 358 });
  expect(state.won).toBeNull();
});

test('the conditions read the island: residents, food days, employment, discoveries, graduates and coverage', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(31)), citizenRules);
  const c = conditionsOf(world);
  const value = (v: Victory, name: Condition['name']) => c[v].find((x) => x.name === name)?.value;
  expect(value('prosperity', 'residents')).toBe(population(world));
  expect(value('learning', 'discoveries')).toBe(world.discoveries.length);
  expect(value('learning', 'graduates')).toBe(world.events.filter((e) => e.kind === 'graduation').length);
  expect(value('learning', 'waterCoverage')).toBe(1000);
  expect(value('stewardship', 'foodCoverage')).toBe(1000);
  const employment = value('prosperity', 'employment') ?? -1;
  expect(employment).toBeGreaterThan(0);
  expect(employment).toBeLessThanOrEqual(1000);
});

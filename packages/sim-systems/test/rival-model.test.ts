import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick, units } from '@civilarium/contracts';
import type { RivalState } from '@civilarium/contracts';
import { createVillage, NEUTRAL_GENES, publicView, rivalChoice, runUntil, stepRival } from '@civilarium/sim-core';
import type { PublicView } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';
import { RIVAL_MODEL } from '@civilarium/content/rival';

// Phase 8 Task 4 (decision 5): the village upriver is a small monthly model, driven by its eight genes and the public
// view alone. Every number here is DRAFT, from content/rival.ts, until the designer has reviewed them.

const start: RivalState = {
  people: 20, food: units(1200), wealth: 0, knowledge: 0, happiness: 1000, environment: 750, waterGot: units(20) * 30, genes: NEUTRAL_GENES,
};
const fair = { weather: 1000, aquiferShare: 750 };

// 20 people, 12 workers, 60% of them farming: 7.2 workers × 3.2 a day × 1.1 for automation = 25.344 a day, 760.32 in
// 30 days, against 600 eaten. Water in full; services 0.5 + 0.5 × 0.5 = 0.75; happiness (1 + 1 + 0.75)/3 = 0.916.
// Happy, with two months of food stored, so one more person; 20 × 0.25 × 0.5 knowledge and 20 × 2 × 0.5 coins.
test('a month of the neutral rival, in whole milliunits', () => {
  expect(stepRival(start, fair)).toEqual({
    people: 21, food: units(1200) + 760_320 - units(600), wealth: 2_000, knowledge: 2_500, happiness: 916, environment: 750, waterGot: 0, genes: NEUTRAL_GENES,
  });
});

test('half its water, and one household leaves; happiness falls with it', () => {
  const after = stepRival({ ...start, waterGot: units(300) }, fair);
  expect([after.people, after.happiness]).toEqual([19, 750]);
});

test('the dry season cuts its harvest by the island\'s weather, and an empty larder is not refilled', () => {
  // 25.344 × 0.6 = 15.2064, to 15.206 a day in whole milliunits: 456.18 in the month. 20 people need 600 and, with
  // nothing stored, eat 456.18: coverage 0.760, so a household leaves.
  const after = stepRival({ ...start, food: 0 }, { ...fair, weather: 600 });
  expect([after.food, after.people, after.happiness]).toEqual([0, 19, Math.floor((760 + 1000 + 750) / 3)]);
});

// The designer's decision after the Phase 9 rival sweep: food beyond 12 months of the village's need spoils, so the
// store stops growing without end once the village is at its cap. 40 people need 40 a day, 1,200 a month: 14,400.
test('food beyond twelve months of need spoils at the month\'s end', () => {
  const full: RivalState = { ...start, people: 40, food: units(20_000), waterGot: units(40) * 30 };
  const after = stepRival(full, fair);
  expect(after.food).toBe(units(14_400));
  // Under the limit nothing spoils: the first test's store keeps everything it grew.
  expect(stepRival(start, fair).food).toBe(units(1200) + 760_320 - units(600));
});

test('the store limit is a rival table: twelve months', () => {
  expect(RIVAL_MODEL.storeMonths).toBe(12);
});

test('its choice at a review comes from its cooperation gene and its trust of you, and it guards a low aquifer', () => {
  const view = (trust: number, aquiferShare = 750): PublicView => ({
    day: 360, yourPopulation: 22, yourFood: 1000, yourWater: 1000, aquifer: aquiferShare * 8_000, aquiferShare, weather: 1000, reviews: [], trust: { mine: 500, theirs: trust },
  });
  expect(rivalChoice(NEUTRAL_GENES, view(500))).toBe('conserve');
  expect(rivalChoice(NEUTRAL_GENES, view(400))).toBe('extract');
  expect(rivalChoice({ ...NEUTRAL_GENES, cooperation: 1000 }, view(400))).toBe('conserve');
  // Below half its conservation gene, 0.25, it conserves whatever it thinks of you.
  expect(rivalChoice(NEUTRAL_GENES, view(0, 200))).toBe('conserve');
});

test('under neutral genes and a player who holds course, the village upriver lives 20 years on Aurel', { timeout: 120_000 }, () => {
  const world = createVillage('aurel', { rival: true });
  const people: number[] = [];
  for (let month = 1; month <= 240; month += 1) {
    runUntil(world, [], tick(firstTickOfDay(gameDay(month * 30 + 1))), citizenRules);
    people.push(world.rival?.state.people ?? 0);
  }
  expect(Math.min(...people)).toBeGreaterThan(0);
  expect(Math.max(...people)).toBeLessThanOrEqual(40);
  // It reads the public view each month, and asks the aquifer for its people's need.
  expect(world.rival?.waterRequest).toBe(units(1) * (world.rival?.state.people ?? 0));
  expect(publicView(world).aquiferShare).toBe(world.rival?.state.environment);
});

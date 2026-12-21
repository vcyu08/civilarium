import { expect, test } from 'vitest';
import { recipes } from '@civilarium/content';
import { gameDay } from '@civilarium/contracts';
import { dailyOutput } from '../production.ts';

const { farm, dock, well, lumberCamp, quarry } = recipes;
const normal = gameDay(1);
const dry = gameDay(400);

test('a fully staffed building makes its GDD section 03 output', () => {
  expect(dailyOutput(farm, 4, normal, 0)).toEqual({ quantity: 24_000, remainder: 0 });
  expect(dailyOutput(dock, 3, normal, 0)).toEqual({ quantity: 15_000, remainder: 0 });
  expect(dailyOutput(well, 1, normal, 0)).toEqual({ quantity: 32_000, remainder: 0 });
  expect(dailyOutput(lumberCamp, 2, normal, 0)).toEqual({ quantity: 4_000, remainder: 0 });
  expect(dailyOutput(quarry, 2, normal, 0)).toEqual({ quantity: 3_000, remainder: 0 });
});

test('the dry season covers days 361 to 450 inclusive and cuts only the farm', () => {
  const farmOn = (day: number) => dailyOutput(farm, 4, gameDay(day), 0).quantity;
  expect([360, 361, 450, 451].map(farmOn)).toEqual([24_000, 14_400, 14_400, 24_000]);
  expect(dailyOutput(dock, 3, dry, 0).quantity).toBe(15_000);
  expect(dailyOutput(well, 1, dry, 0).quantity).toBe(32_000);
  expect(dailyOutput(lumberCamp, 2, dry, 0).quantity).toBe(4_000);
});

test('M02: a short-handed farm follows its labor curve, and labor-only recipes fall in step with labor', () => {
  // 24 * 0.75^0.55 = 20.4876..., the TDD's "about 20.49" for three average workers before modifiers.
  expect(dailyOutput(farm, 3, normal, 0).quantity).toBe(20_487);
  expect(dailyOutput(farm, 0, normal, 0)).toEqual({ quantity: 0, remainder: 0 });
  // Phase 3 decision 1: β = 1, so two of three dock workers land two thirds of the catch.
  expect(dailyOutput(dock, 2, normal, 0).quantity).toBe(10_000);
  expect(dailyOutput(well, 0, normal, 0)).toEqual({ quantity: 0, remainder: 0 });
  // A well keeper at the newcomer ramp of 0.6 draws 0.6 of the water.
  expect(dailyOutput(well, 1, normal, 0, 0.6 * 480 * 1_000_000).quantity).toBe(19_200);
});

test('M02: river frontage adds 25% to a farm, and the dry season multiplies the whole of A', () => {
  expect(dailyOutput(farm, 4, normal, 0, undefined, 250).quantity).toBe(30_000);
  expect(dailyOutput(farm, 4, dry, 0, undefined, 250).quantity).toBe(18_000);
});

test('M02: the TDD reference exponents for the farm and the quarry', () => {
  expect(farm.exponents).toEqual({ capital: 0.1, labor: 0.55, resource: 0.35, energy: 0 });
  expect(quarry.exponents).toEqual({ capital: 0.3, labor: 0.3, resource: 0.4, energy: 0 });
  // Two average quarry workers make 3 stone; one makes 3 × 0.5^0.3.
  expect(dailyOutput(quarry, 1, normal, 0).quantity).toBe(Math.floor(3000 * 0.5 ** 0.3));
});

test('what rounding leaves over is carried, so no output is lost over time', () => {
  let carried = 0;
  let total = 0;
  for (let day = 1; day <= 360; day += 1) {
    const made = dailyOutput(farm, 3, gameDay(day), carried);
    expect(Number.isSafeInteger(made.remainder) && made.remainder >= 0).toBe(true);
    total += made.quantity;
    carried = made.remainder;
  }
  // Math.pow is close enough for a whole-number check; the engine itself uses the pinned version.
  expect(total).toBe(Math.floor(360 * 24_000 * 0.75 ** 0.55));
  expect(total).toBeGreaterThan(360 * 20_487);
});

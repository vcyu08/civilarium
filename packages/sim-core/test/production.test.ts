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

test('a short-handed farm follows the labor curve; flat recipes need a full crew', () => {
  // 24 * 0.75^0.55 = 20.4876..., the TDD's "about 20.49".
  expect(dailyOutput(farm, 3, normal, 0).quantity).toBe(20_487);
  expect(dailyOutput(farm, 0, normal, 0)).toEqual({ quantity: 0, remainder: 0 });
  expect(dailyOutput(dock, 2, normal, 0)).toEqual({ quantity: 0, remainder: 0 });
  expect(dailyOutput(well, 0, normal, 0)).toEqual({ quantity: 0, remainder: 0 });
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

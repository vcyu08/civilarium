import { expect, test } from 'vitest';
import {
  add, centicoins, coins, dayOfTick, firstTickOfDay, gameDay, milliunits, multiply, subtract, tick, toCoins, toUnits, units,
} from '../index.ts';

test('coins convert to hundredths and back exactly', () => {
  expect(coins(200)).toBe(20_000);
  expect(coins(0.6)).toBe(60);
  expect(coins(1.15)).toBe(115); // 1.15 * 100 is 114.99999999999999 in floating point
  expect(toCoins(centicoins(115))).toBe(1.15);
});

test('goods convert to thousandths and back exactly', () => {
  expect(units(500)).toBe(500_000);
  expect(units(14.4)).toBe(14_400);
  expect(units(1.001)).toBe(1_001);
  expect(toUnits(milliunits(14_400))).toBe(14.4);
});

test('every hundredth and thousandth in a wide range survives a round trip', () => {
  for (let n = 0; n <= 100_000; n += 1) {
    if (coins(n / 100) !== n || units(n / 1000) !== n) throw new Error(`round trip failed at ${n}`);
  }
});

test('amounts finer than the stored unit are rejected, not rounded', () => {
  expect(() => coins(0.605)).toThrow(RangeError);
  expect(() => units(0.0005)).toThrow(RangeError);
});

test.each([NaN, Infinity, -Infinity, 2 ** 53, 1.5])('raw amounts and times reject %s', (bad) => {
  for (const make of [centicoins, milliunits, tick, gameDay]) expect(() => make(bad)).toThrow(RangeError);
});

test.each([NaN, Infinity, -Infinity, 1e300, Number.MAX_SAFE_INTEGER])('conversions reject %s', (bad) => {
  expect(() => coins(bad)).toThrow(RangeError);
  expect(() => units(bad)).toThrow(RangeError);
});

test('negative zero is normalized, so equal states have equal bytes', () => {
  expect(Object.is(milliunits(-0), 0)).toBe(true);
  expect(Object.is(units(-0), 0)).toBe(true);
  expect(Object.is(multiply(milliunits(-5), 0), 0)).toBe(true);
});

test('arithmetic is exact and rejects overflow', () => {
  const max = milliunits(Number.MAX_SAFE_INTEGER);
  expect(add(units(680), units(14.4))).toBe(694_400);
  expect(subtract(units(1), units(24))).toBe(-23_000);
  expect(multiply(units(1), 24)).toBe(24_000);
  expect(() => add(max, milliunits(1))).toThrow(RangeError);
  expect(() => subtract(milliunits(-Number.MAX_SAFE_INTEGER), milliunits(1))).toThrow(RangeError);
  expect(() => multiply(max, 2)).toThrow(RangeError);
  expect(() => multiply(units(1), 0.5)).toThrow(RangeError);
});

test('money and goods cannot be mixed', () => {
  // @ts-expect-error coins and goods are different units
  add(coins(1), units(1));
  // @ts-expect-error a plain number has no unit
  add(units(1), 1);
});

test('days count from 1 and hold four ticks', () => {
  expect([0, 3, 4].map((t) => dayOfTick(tick(t)))).toEqual([1, 1, 2]);
  expect(firstTickOfDay(gameDay(1))).toBe(0);
  expect(firstTickOfDay(gameDay(361))).toBe(1440);
  expect(dayOfTick(tick(1439))).toBe(360);
  expect(() => tick(-1)).toThrow(RangeError);
  expect(() => gameDay(0)).toThrow(RangeError);
  expect(() => firstTickOfDay(gameDay(Number.MAX_SAFE_INTEGER))).toThrow(RangeError);
});

import { expect, test } from 'vitest';
import { exp, log, pow } from '../math.ts';

test('exact cases are exact', () => {
  expect(exp(0)).toBe(1);
  expect(log(1)).toBe(0);
  expect(pow(1, 0.55)).toBe(1); // M14: the founding farm has L = 4, so (L/4)^0.55 must be exactly 1
  expect(pow(0.75, 0)).toBe(1);
  expect(pow(0, 0.55)).toBe(0);
  expect(pow(2, 10)).toBe(1024);
  expect(pow(3, 1)).toBe(3);
  expect(pow(2, -1074)).toBe(Number.MIN_VALUE);
});

test('very negative exponents underflow to zero', () => {
  expect(exp(-800)).toBe(0);
  expect(pow(0.5, 2000)).toBe(0);
});

test('undefined or overflowing results throw instead of becoming nonfinite state', () => {
  const bad = [
    () => exp(710), () => exp(NaN), () => exp(Infinity), () => log(0), () => log(-1), () => log(NaN),
    () => pow(-1, 2), () => pow(0, -1), () => pow(10, 400), () => pow(NaN, 0), () => pow(2, Infinity),
  ];
  for (const call of bad) expect(call).toThrow(RangeError);
});

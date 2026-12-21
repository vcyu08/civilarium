import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import { exp, randomFraction, randomUint32, seedKey, streams } from '../index.ts';

// Phase 2 exit checklist: the new random draws match bit for bit in Chrome, Safari, Firefox and Node. These answers
// were computed in Node; the browser runs of this file check them in each engine. Floats are compared exactly.

const key = seedKey('aurel');

test.each([
  ['decisions', 1653830864, 1105647503, 0.38506250150372523],
  ['illness', 723619107, 541691914, 0.1684807081594708],
  ['demography', 64040967, 2531084653, 0.014910700337543936],
  ['migration', 311271559, 74780553, 0.07247356110943737],
] as const)('the %s stream gives its known answers', (name, first, second, fraction) => {
  expect(randomUint32(key, streams[name], tick(119), 7, 0)).toBe(first);
  expect(randomUint32(key, streams[name], tick(359), 21, 1)).toBe(second);
  expect(randomFraction(key, streams[name], tick(119), 7, 0)).toBe(fraction);
});

test('monthly chances from yearly rates, 1 − exp(−h/12), with the pinned exp', () => {
  expect(1 - exp(-0.015 / 12)).toBe(0.0012492190754190835);
  expect(1 - exp(-0.04 / 12)).toBe(0.0033277839454767255);
});

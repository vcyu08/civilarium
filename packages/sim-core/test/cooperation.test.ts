import { expect, test } from 'vitest';
import { discountedReturn, nextTrust, payoff, playRounds } from '../index.ts';

// Phase 8 Task 2 (TDD M07): "Payoffs for CC, CE, EC and EE are (4,4), (1,6), (6,1) and (2,2) … Update perceived trust
// as 0.8 × prior + 0.2 × last cooperation indicator, starting at 0.5. Compare discounted returns Σ δᵗuₜ … with δ = 0.9
// over 20 rounds." Scores and trust are in thousandths.

test('the payoff table, row player first', () => {
  expect(payoff('conserve', 'conserve')).toEqual([4, 4]);
  expect(payoff('conserve', 'extract')).toEqual([1, 6]);
  expect(payoff('extract', 'conserve')).toEqual([6, 1]);
  expect(payoff('extract', 'extract')).toEqual([2, 2]);
});

test('in a single round extraction wins against either action', () => {
  expect(payoff('extract', 'conserve')[0]).toBeGreaterThan(payoff('conserve', 'conserve')[0]);
  expect(payoff('extract', 'extract')[0]).toBeGreaterThan(payoff('conserve', 'extract')[0]);
});

test('trust starts at 0.5 and moves 20% toward whether the other side conserved, to the nearest thousandth', () => {
  // 0.8 × 500 + 0.2 × 1000 = 600; 0.8 × 600 + 200 = 680; 0.8 × 680 + 0 = 544.
  expect(nextTrust(500, true)).toBe(600);
  expect(nextTrust(600, true)).toBe(680);
  expect(nextTrust(680, false)).toBe(544);
  // 0.8 × 744 + 200 = 795.2, to 795; 0.8 × 794 + 200 = 835.2, to 835; 0.8 × 3 = 2.4, to 2; 0.8 × 7 = 5.6, to 6.
  expect(nextTrust(744, true)).toBe(795);
  expect(nextTrust(3, false)).toBe(2);
  expect(nextTrust(7, false)).toBe(6);
  expect(nextTrust(1000, true)).toBe(1000);
  expect(nextTrust(0, false)).toBe(0);
});

// Σ_{t=0}^{19} 0.9ᵗ = (1 − 0.9²⁰)/0.1 = 8.7842334591886142398…, so 4 of it is 35.1369…, 2 of it 17.5684…, and from round
// 1 on (Σ_{t=1}^{19} = 7.7842334…) a reciprocal player against a fixed extractor gets 1 + 15.5684… = 16.568 and the
// extractor 6 + 15.5684… = 21.568.
test('discounted 20-round returns at δ = 0.9: repeated cooperation outperforms repeated extraction', () => {
  expect(discountedReturn(Array.from({ length: 20 }, () => 4))).toBe(35_137);
  expect(discountedReturn(Array.from({ length: 20 }, () => 2))).toBe(17_568);
  expect(discountedReturn([1])).toBe(1000);
  expect(discountedReturn([0, 1])).toBe(900);
  // 0.9¹⁹ = 0.1350851717672992089, to 0.135.
  expect(discountedReturn([...Array.from({ length: 19 }, () => 0), 1])).toBe(135);
});

test('reciprocal and fixed strategies over 20 rounds, with both histories', () => {
  const cooperate = playRounds('reciprocal', 'reciprocal', 20);
  expect(cooperate.returns).toEqual([35_137, 35_137]);
  expect(cooperate.choices.every(([a, b]) => a === 'conserve' && b === 'conserve')).toBe(true);
  const exploited = playRounds('reciprocal', 'always-extract', 20);
  expect(exploited.returns).toEqual([16_568, 21_568]);
  expect(exploited.choices.slice(0, 2)).toEqual([['conserve', 'extract'], ['extract', 'extract']]);
  expect(playRounds('always-extract', 'always-extract', 20).returns).toEqual([17_568, 17_568]);
  // Against a reciprocal side, cooperating throughout beats extracting throughout.
  expect(playRounds('always-conserve', 'reciprocal', 20).returns[0]).toBeGreaterThan(playRounds('always-extract', 'reciprocal', 20).returns[0]);
  // Each side's perceived trust of the other, round by round, starting at 0.5.
  expect(exploited.trust.slice(0, 3)).toEqual([[500, 500], [400, 600], [320, 480]]);
});

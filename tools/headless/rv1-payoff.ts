import type { WaterChoice } from '@civilarium/contracts';
import { discountedReturn, payoff, playRounds } from '@civilarium/sim-core';

/**
 * RV1 (Phase 8 decision 11, TDD M07 and the Phase 8 exit evidence "Reproduce payoff table"): the table, the single
 * round in which extraction wins against either action, and the discounted 20-round returns at δ = 0.9, in which
 * repeated cooperation outperforms repeated extraction. Returns are in thousandths.
 */
export function rv1Payoff(): void {
  const table: [WaterChoice, WaterChoice, readonly [number, number]][] = [
    ['conserve', 'conserve', [4, 4]], ['conserve', 'extract', [1, 6]], ['extract', 'conserve', [6, 1]], ['extract', 'extract', [2, 2]],
  ];
  for (const [a, b, want] of table) {
    const got = payoff(a, b);
    if (got[0] !== want[0] || got[1] !== want[1]) throw new Error(`${a}/${b} pays ${got.join(',')}, not ${want.join(',')}`);
  }
  for (const theirs of ['conserve', 'extract'] as const) {
    if (payoff('extract', theirs)[0] <= payoff('conserve', theirs)[0]) throw new Error(`against ${theirs}, extraction does not win a single round`);
  }
  // 4 × (1 − 0.9²⁰)/0.1 = 35.137 and 2 × the same = 17.568; a reciprocal side against a fixed extractor 16.568 and 21.568.
  const expected: [Parameters<typeof playRounds>[0], Parameters<typeof playRounds>[1], readonly [number, number]][] = [
    ['reciprocal', 'reciprocal', [35_137, 35_137]],
    ['always-extract', 'always-extract', [17_568, 17_568]],
    ['reciprocal', 'always-extract', [16_568, 21_568]],
    ['always-conserve', 'always-conserve', [35_137, 35_137]],
  ];
  for (const [a, b, want] of expected) {
    const { returns } = playRounds(a, b, 20);
    if (returns[0] !== want[0] || returns[1] !== want[1]) throw new Error(`${a} against ${b} returns ${returns.join(',')}, not ${want.join(',')}`);
  }
  if (discountedReturn(Array.from({ length: 20 }, () => 4)) <= discountedReturn(Array.from({ length: 20 }, () => 2))) {
    throw new Error('repeated cooperation does not outperform repeated extraction');
  }
}

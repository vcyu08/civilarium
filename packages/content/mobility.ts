/**
 * M08 Markov mobility (TDD section 04): annual proposal rows for lower, middle and upper class, each to lower, middle
 * and upper. Class comes from trailing 12-month income: below 0.6 of the median is lower, above 1.6 is upper.
 */
export const MOBILITY = {
  rows: [[0.75, 0.23, 0.02], [0.12, 0.78, 0.10], [0.03, 0.17, 0.80]],
  lowerBelow: 0.6,
  upperAbove: 1.6,
} as const;

import { expect, test } from 'vitest';
import { outlookLines } from '../fish.ts';

// Phase 5 Task 4: the dock preview's words.

test('two docks from 800: the stock falls and no level can sustain the catch', () => {
  expect(outlookLines({ level: 800_000, request: 30_000, falling: 17_200, in90: 15_000, threshold: null })).toEqual([
    'Fish stock 800 of 1,000. The docks would ask 30 a day, so it falls 17.2 a day at first and stands at 15 in 90 days.',
    'No stock can keep up with 30 a day: the most fish ever regrow in a day is 20.',
  ]);
});

test('one Nets dock: the threshold is named', () => {
  expect(outlookLines({ level: 800_000, request: 18_000, falling: 5_200, in90: 400_000, threshold: 341_887 })[1])
    .toBe('Regrowth keeps up only while the stock stays above 341.887.');
  expect(outlookLines({ level: 500_000, request: 0, falling: -20_000, in90: 900_000, threshold: 0 })[0]).toContain('grows 20 a day');
});

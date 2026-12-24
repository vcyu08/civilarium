import { expect, test } from 'vitest';
import { deathReason, departureReason } from '../reasons.ts';

// Civilarium 1.1 Task 2: each death and departure says why, in the same words in the announcements and the chronicle.

test('a death says illness, or the limit the village outgrew', () => {
  expect(deathReason({ illness: 1, crowded: 0 })).toBe(' of illness');
  expect(deathReason({ illness: 0, crowded: 1 })).toBe(' when the village had more people than its food could support');
  expect(deathReason({ illness: 0, crowded: 2 })).toBe(' when the village had more people than its water could support');
  expect(deathReason({ illness: 0, crowded: 3 })).toBe(' when the village had more people than its beds could hold');
});

test('a death at the baseline rate, or from an earlier save, adds nothing', () => {
  expect(deathReason({ illness: 0, crowded: 0 })).toBe('');
  expect(deathReason({ illness: 0 })).toBe('');
});

test('a departure says how many months short of which staples, and of low trust', () => {
  expect(departureReason({ shortMonths: 1, staplesMonths: 1, food: 1, water: 0, trustMonths: 0 })).toBe(' after a month short of food');
  expect(departureReason({ shortMonths: 3, staplesMonths: 3, food: 1, water: 1, trustMonths: 0 })).toBe(' after 3 months short of food and water');
  expect(departureReason({ shortMonths: 4, staplesMonths: 0, food: 0, water: 0, trustMonths: 4 })).toBe(' after 4 months of low trust');
  expect(departureReason({ shortMonths: 4, staplesMonths: 2, food: 0, water: 1, trustMonths: 4 }))
    .toBe(' after 2 months short of water and 4 months of low trust');
});

test('a departure from an earlier save, which recorded only its months, adds nothing', () => {
  expect(departureReason({ shortMonths: 3 })).toBe('');
});

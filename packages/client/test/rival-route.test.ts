import { expect, test } from 'vitest';
import { isGreybox, isRival } from '../greybox.ts';

// Phase 8 Task 1 (decision 1): `?rival` starts a game with the village upriver, in its own saves.
test('?rival opens the rival game, and nothing else does', () => {
  expect(isRival('?rival')).toBe(true);
  expect(isRival('?playtest&rival')).toBe(true);
  expect(isRival('')).toBe(false);
  expect(isRival('?greybox')).toBe(false);
  expect(isGreybox('?rival')).toBe(false);
});

import { expect, test } from 'vitest';
import { droughtRecovery } from '../headless/recovery.ts';

// Phase 5 Task 8, decision 5: the chronicle names the day a staple's coverage is back where it stood before a crisis.

test('after a scripted drought, the chronicle names the day food coverage recovers, linked to the drought', () => {
  const { entries, droughtFact, lastShortageDay, linked } = droughtRecovery();
  // Food ran short in the dry season, so coverage fell; the 30-day window clears 30 days after the last shortage.
  expect(lastShortageDay).toBeGreaterThan(361);
  const food = entries.find((e) => e.measurements['food'] === 1);
  expect(food?.day).toBe(lastShortageDay + 30);
  expect(food?.record).toEqual({ kind: 'event', id: droughtFact });
  expect(food?.measurements['days']).toBe(lastShortageDay + 30 - 361);
  expect(linked).toBe(true);
  // Water never ran short, so it never needed recovering.
  expect(entries.some((e) => e.measurements['water'] === 1)).toBe(false);
});

test('a crisis not yet over has no recovery entry', () => {
  const { entries, lastShortageDay } = droughtRecovery(440);
  expect(lastShortageDay).toBeGreaterThan(0);
  expect(entries).toEqual([]);
});

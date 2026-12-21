import { expect, test } from 'vitest';
import { passiveRun, schoolRun } from '../headless/balance.ts';

// Phase 2 Task 14, Done when: on the Aurel seed the passive village holds 24 residents and five job seekers on day 60
// and misses meals in the dry season. The other seeds are reported by `node tools/headless/balance-run.ts`, not tested.

test('the passive Aurel: 24 residents and five job seekers on day 60, and missed meals in the dry season', () => {
  const report = passiveRun('aurel');
  expect(report.residents).toBe(24);
  expect(report.seekers).toBe(5);
  expect(report.dryMissed).toBeGreaterThan(0);
});

test('once a school stands on Aurel, Elara moves to it at the first month close', () => {
  const report = schoolRun('aurel');
  expect(report.schoolDay).toBe(12);
  expect(report.firstMoveAfter).toBe(18);
});

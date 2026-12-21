import { expect, test } from 'vitest';
import { taxRun } from '../headless/tax-balance.ts';

// Phase 4 Task 11: the balance run plays to day 450 and reports each measure; Aurel only, so the suite stays quick.

test('on Aurel each band is granted once its research is in, and the report is complete', () => {
  const runs = ([0, 10, 20] as const).map((tax) => taxRun('aurel', 'writing', tax));
  const [none, ten, twenty] = runs;
  expect(none?.taxFrom).toBe(1);
  for (const r of runs) {
    expect(r.food).toBeGreaterThanOrEqual(0);
    expect(r.food).toBeLessThanOrEqual(1000);
    expect(r.water).toBeLessThanOrEqual(1000);
    expect(Object.keys(r.held).sort()).toEqual(['learning', 'prosperity', 'stewardship']);
  }
  // 10% waits for Currency, and 20% for Ledgers, which needs three Settlement discoveries first.
  expect(ten?.taxFrom).toBeGreaterThan(1);
  expect(twenty?.taxFrom).toBeGreaterThan(ten?.taxFrom ?? 0);
  expect(taxRun('aurel', 'writing', 10)).toEqual(ten);
}, 120_000);

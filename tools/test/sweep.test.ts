import { expect, test } from 'vitest';
import { beats, liveValues, sweepRun, VARIANTS } from '../headless/sweep.ts';
import type { SweepRun } from '../headless/sweep.ts';

// Phase 5 Task 11: the sweep changes one variable for one run and puts it back; content on disk is never changed.

test('a swept variable acts during its run and is restored afterwards', () => {
  const base = sweepRun('aurel', 'school', { variable: 'none' });
  const harsh = sweepRun('aurel', 'school', { variable: 'droughtLoss', value: 0.6 });
  // Aurel's school-first island misses 82 meals in the dry season at the default 40% loss, and more at 60%.
  expect(base.dryMissed).toBe(82_045);
  expect(harsh.dryMissed).toBeGreaterThan(base.dryMissed);
  expect(liveValues()).toEqual([0.04, 0.12, 600]);
  expect(VARIANTS).toHaveLength(7);
});

// The designer's ruling on the Phase 5 sweep (option A): near-equal results are ties at each step.
test('paired comparison: survival, then the weaker staple, then residents, then the earlier Antiquity, near-equal as ties', () => {
  const run = (change: Partial<SweepRun>): SweepRun => ({
    seed: 's', script: 'farm', variant: 'defaults', survived: true, residents: 20, antiquityDay: 200, food: 1000, water: 900,
    dryMissed: 0, choicesPerAdultYear: 0, idle: 0, busiestEdge: { quantity: 0, day: 0, edge: '' }, ...change,
  });
  expect(beats(run({}), run({ survived: false, residents: 40 }))).toBe(1);
  // The weaker staple decides past 10 thousandths; within them, the next step does.
  expect(beats(run({ water: 800, food: 1000 }), run({ water: 900, food: 850 }))).toBe(-1);
  expect(beats(run({ water: 890, residents: 25 }), run({ water: 900 }))).toBe(1);
  expect(beats(run({ water: 889 }), run({ water: 900, residents: 25 }))).toBe(-1);
  // Residents decide past one; Antiquity past 30 days.
  expect(beats(run({ residents: 21 }), run({}))).toBe(0);
  expect(beats(run({ residents: 22 }), run({}))).toBe(1);
  expect(beats(run({ antiquityDay: 170 }), run({}))).toBe(0);
  expect(beats(run({ antiquityDay: 169 }), run({}))).toBe(1);
  expect(beats(run({ antiquityDay: null }), run({}))).toBe(-1);
  expect(beats(run({}), run({}))).toBe(0);
});

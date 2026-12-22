import { expect, test } from 'vitest';
import { dockCatch } from '../headless/harvest.ts';

// Phase 5 Task 2: harvest is limited to the stock, and the part a building could not take is recorded there.
const units = (n: number) => n * 1000;

test('a dock on a stock of 10 delivers 10 and records the 5 it could not catch', () => {
  const first = dockCatch(units(10), 1, 2);
  const [dock] = first.dockIds;
  expect(first.taken).toEqual([[`building:${dock}`, units(10)]]);
  expect(first.shortfalls).toEqual([{ tick: 3, buildingId: dock, stock: 'fish', quantity: units(5) }]);
  // Each day's regrowth is worked on the day's opening stock, so a fished-out stock keeps a trickle (TDD M10):
  // 80 × 10,000 × 990,000 / 10⁹ = 792, then 80 × 792 × 999,208 / 10⁹ = 63, then 5, each caught the next day.
  const later = dockCatch(units(10), 1, 4);
  expect(later.fishLeft).toBe(5);
  expect(later.shortfalls.map((s) => s.quantity)).toEqual([units(5), units(15) - 792, units(15) - 63]);
  expect(later.ledgerProblems).toBe(0);
});

test('two docks on a short stock share it by request, and the order they are listed in changes nothing', () => {
  const forward = dockCatch(units(20), 2, 2);
  expect(dockCatch(units(20), 2, 2, true).taken).toEqual(forward.taken);
  expect(forward.taken.map(([, q]) => q)).toEqual([units(10), units(10)]);
  expect(forward.fishLeft).toBeGreaterThanOrEqual(0);
});

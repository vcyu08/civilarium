import { expect, test } from 'vitest';
import { a06Terrain } from '../headless/a06-terrain.ts';
import { floodRun } from '../headless/flood.ts';

// Phase 5 Task 9: floods close the bridge through A06's path; A06 itself passes as before.

test('A06 passes as before', () => {
  expect(() => a06Terrain()).not.toThrow();
});

test('a flood closes the bridge for 10 days with no phantom deliveries, and routes return at the next graph revision', () => {
  const { firedDay, closedDays, days, ledgerProblems } = floodRun();
  expect(closedDays).toEqual(Array.from({ length: 10 }, (_, i) => firedDay + 1 + i));
  const closed = days.filter((d) => closedDays.includes(d.day));
  // Nothing crosses while closed: deliveries stand still and the food waits at the far farm, growing each day.
  expect(new Set(closed.map((d) => d.delivered)).size).toBe(1);
  expect(closed.every((d) => !d.linked)).toBe(true);
  for (let i = 1; i < closed.length; i += 1) expect(closed[i]?.waiting).toBeGreaterThan(closed[i - 1]?.waiting ?? 0);
  // The dawn after the tenth day raises the graph revision once, the route returns and the waiting food crosses.
  const lastClosed = closed.at(-1);
  const reopened = days.find((d) => d.day === (lastClosed?.day ?? 0) + 1);
  expect(reopened?.version).toBe((lastClosed?.version ?? 0) + 1);
  expect(reopened?.linked).toBe(true);
  const after = days.find((d) => d.day === (lastClosed?.day ?? 0) + 2);
  expect(after?.waiting).toBe(0);
  expect(after?.delivered).toBeGreaterThan(lastClosed?.delivered ?? 0);
  expect(ledgerProblems).toBe(0);
});

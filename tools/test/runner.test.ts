import { expect, test } from 'vitest';
import { runFixtures } from '../headless/runner.ts';

test('an empty fixture list passes', () => {
  expect(runFixtures([], () => undefined)).toBe(0);
});

test('a failing fixture is counted and later fixtures still run', () => {
  const lines: string[] = [];
  const failed = runFixtures(
    [
      { id: 'bad', run: () => { throw new Error('off by one'); } },
      { id: 'good', run: () => undefined },
    ],
    (line) => { lines.push(line); },
  );
  expect(failed).toBe(1);
  expect(lines).toEqual(['FAIL bad: off by one', 'PASS good', '1 passed, 1 failed']);
});

import { expect, test } from 'vitest';
import { runFixtures } from '../headless/runner.ts';

test('an empty fixture list passes', async () => {
  expect(await runFixtures([], () => undefined)).toBe(0);
});

test('a failing fixture is counted and later fixtures still run', async () => {
  const lines: string[] = [];
  const failed = await runFixtures(
    [
      { id: 'bad', run: () => { throw new Error('off by one'); } },
      { id: 'late', run: () => Promise.reject(new Error('too late')) },
      { id: 'good', run: () => undefined },
    ],
    (line) => { lines.push(line); },
  );
  expect(failed).toBe(2);
  expect(lines).toEqual(['FAIL bad: off by one', 'FAIL late: too late', 'PASS good', '1 passed, 2 failed']);
});

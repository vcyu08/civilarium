import { expect, test } from 'vitest';
import { asBranchCheck } from '../headless/as-branch.ts';

// Phase 7 Task 2: "As this branch did" reproduces the branch's own hash at its last save.

test('as this branch did, from Before the drought, reaches branch B exactly', { timeout: 60_000 }, async () => {
  const { commands, played, branch } = await asBranchCheck();
  expect(commands).toBeGreaterThan(0);
  expect(played).toBe(branch);
});

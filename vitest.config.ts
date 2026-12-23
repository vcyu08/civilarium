import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Phase 9 Task 12: a ten-year simulation test that takes under a second on the test Mac passed 5 seconds on CI's
  // runner, so the limit for one test is 30 seconds.
  test: { include: ['packages/*/test/**/*.test.ts', 'tools/test/**/*.test.ts'], testTimeout: 30_000 },
});

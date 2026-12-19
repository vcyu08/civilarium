import type { Fixture } from './fixtures.ts';

/** Runs every fixture, even after a failure, so one CI run reports all broken ones. Returns the failure count. */
export async function runFixtures(fixtures: readonly Fixture[], report: (line: string) => void): Promise<number> {
  let failed = 0;
  for (const fixture of fixtures) {
    try {
      await fixture.run();
      report(`PASS ${fixture.id}`);
    } catch (error) {
      failed += 1;
      report(`FAIL ${fixture.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  report(`${fixtures.length - failed} passed, ${failed} failed`);
  return failed;
}

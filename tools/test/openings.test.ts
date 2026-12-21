import { expect, test } from 'vitest';
import { openingRun } from '../headless/openings.ts';

// Phase 3 Task 11, Done when: the spread is reported, not tuned, and the three openings differ in at least one
// reported number. The 100-seed spread is printed by `node tools/headless/openings-run.ts`; here only Aurel runs.

test('on Aurel the three openings each build what they set out to, and differ in at least one reported number', () => {
  const [writing, pottery, dock] = (['writing', 'pottery', 'dock'] as const).map((o) => openingRun('aurel', o));
  if (!writing || !pottery || !dock) throw new Error('missing run');
  expect(writing.built.school).not.toBeNull();
  expect(pottery.built.granary).not.toBeNull();
  expect(dock.built.dock).not.toBeNull();
  // Pottery first delays the school past Writing first's.
  expect(pottery.built.school ?? 0).toBeGreaterThan(writing.built.school ?? 0);
  const numbers = (r: typeof writing) => [r.dryMissed, r.residents, r.elaraAtSchool, r.elaraTeaches, r.waterMissed, r.departures];
  expect(new Set([writing, pottery, dock].map((r) => JSON.stringify(numbers(r)))).size).toBeGreaterThan(1);
});

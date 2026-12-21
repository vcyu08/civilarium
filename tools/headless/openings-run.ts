import { SEEDS } from './balance.ts';
import { openingRun, OPENINGS } from './openings.ts';
import type { Opening } from './openings.ts';

// Phase 3 Task 11: prints the spread over 100 seeds for each opening. Run with `node tools/headless/openings-run.ts`.

const spread = (values: readonly number[]): string => {
  if (values.length === 0) return 'none';
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
  const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  return `min ${at(0)}, 10% ${at(0.1)}, median ${at(0.5)}, 90% ${at(0.9)}, max ${sorted.at(-1) ?? 0}, mean ${mean.toFixed(2)}`;
};

for (const opening of Object.keys(OPENINGS) as Opening[]) {
  const runs = SEEDS.map((seed) => openingRun(seed, opening));
  const aurel = runs[0];
  console.log(`\n${opening} first (${OPENINGS[opening].research.join(', ')}; builds ${OPENINGS[opening].builds.join(', ')}), ${runs.length} seeds:`);
  console.log(`  Aurel: ${((aurel?.dryMissed ?? 0) / 1000).toFixed(3)} meals missed, ${aurel?.residents} residents on day 450, Elara at the school from day ${aurel?.elaraAtSchool ?? 'never'}, teaching from day ${aurel?.elaraTeaches ?? 'never'}`);
  console.log(`  dry-season meals missed: ${spread(runs.map((r) => Math.round(r.dryMissed / 1000)))}; seeds missing any: ${runs.filter((r) => r.dryMissed > 0).length}`);
  console.log(`  residents on day 450: ${spread(runs.map((r) => r.residents))}`);
  console.log(`  water missed over 450 days: ${spread(runs.map((r) => Math.round(r.waterMissed / 1000)))}; seeds missing any: ${runs.filter((r) => r.waterMissed > 0).length}`);
  console.log(`  households that left: ${spread(runs.map((r) => r.departures))}`);
  const atSchool = runs.flatMap((r) => (r.elaraAtSchool === null ? [] : [r.elaraAtSchool]));
  const teaches = runs.flatMap((r) => (r.elaraTeaches === null ? [] : [r.elaraTeaches]));
  console.log(`  Elara goes to the school in ${atSchool.length} seeds; first day: ${spread(atSchool)}`);
  console.log(`  Elara teaches in ${teaches.length} seeds; first day: ${spread(teaches)}`);
  for (const type of OPENINGS[opening].builds) {
    const days = runs.flatMap((r) => { const d = r.built[type]; return d === null || d === undefined ? [] : [d]; });
    console.log(`  ${type} stands in ${days.length} seeds; day it stands: ${spread(days)}`);
  }
}

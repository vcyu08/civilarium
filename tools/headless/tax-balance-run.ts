import { VICTORIES } from '@civilarium/contracts';
import { SEEDS } from './balance.ts';
import { OPENINGS } from './openings.ts';
import type { Opening } from './openings.ts';
import { TAX_BANDS, taxRun } from './tax-balance.ts';

// Phase 4 Task 11: prints the spread over 100 seeds for each opening and tax band. Reported, not tuned.
// Run with `node tools/headless/tax-balance-run.ts`.

const spread = (values: readonly number[]): string => {
  if (values.length === 0) return 'none';
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
  const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  return `min ${at(0)}, 10% ${at(0.1)}, median ${at(0.5)}, 90% ${at(0.9)}, max ${sorted.at(-1) ?? 0}, mean ${mean.toFixed(1)}`;
};
const some = <T>(values: readonly (T | null)[]): T[] => values.flatMap((v) => (v === null ? [] : [v]));

for (const opening of Object.keys(OPENINGS) as Opening[]) {
  for (const tax of TAX_BANDS) {
    const runs = SEEDS.map((seed) => taxRun(seed, opening, tax));
    console.log(`\n${opening} first, income tax ${tax}%, ${runs.length} seeds:`);
    const from = some(runs.map((r) => r.taxFrom));
    console.log(`  band in force in ${from.length} seeds; from day: ${spread(from)}`);
    const wages = some(runs.map((r) => r.wage));
    console.log(`  gross wage per paid worker-day, days 421-450 (hundredths): ${spread(wages)}; seeds with no wages: ${runs.length - wages.length}`);
    const gini = some(runs.map((r) => r.gini));
    console.log(`  Gini on day 450 (thousandths): ${spread(gini)}; seeds with no measure: ${runs.length - gini.length}`);
    console.log(`  food coverage on day 450 (thousandths): ${spread(runs.map((r) => r.food))}`);
    console.log(`  water coverage on day 450 (thousandths): ${spread(runs.map((r) => r.water))}`);
    for (const v of VICTORIES) console.log(`  ${v}: longest run held (days): ${spread(runs.map((r) => r.held[v]))}; won in ${runs.filter((r) => r.won === v).length}`);
    console.log(`  residents on day 450: ${spread(runs.map((r) => r.residents))}`);
  }
}

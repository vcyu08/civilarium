import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import { compare, summarize } from '@civilarium/lab';
import type { PlanName } from '@civilarium/lab';
import { makeSave, MemoryShelf, runForecastJob, SaveFile } from '@civilarium/runtime';
import type { ForecastRun } from '@civilarium/runtime';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 7 exit run (GDD "Compare two futures", step 5): the default paired forecast from Before the drought, through
// the same job the lab worker runs, outside the test suite because it takes minutes. `node tools/headless/step5-run.ts
// [paths] [years]` prints the report's numbers and the time taken; the numbers depend only on the save and seed.

const paths = Number(process.argv[2] ?? 100);
const years = Number(process.argv[3] ?? 10);
const plans: readonly PlanName[] = ['hold-course', 'dock-first'];

const shelf = new MemoryShelf();
const file = new SaveFile(shelf);
const world = createVillage('aurel');
runUntil(world, [], tick(330 * TICKS_PER_DAY), citizenRules);
await file.write(0, [], makeSave(world, 0, undefined, 'Before the drought'));
const slot = (await shelf.read()).saves[0]?.slot ?? -1;

// A box, because the type checker cannot see the callback assign a plain variable.
const result: { run: ForecastRun | null } = { run: null };
const started = Date.now();
await runForecastJob(file, { type: 'Forecast', jobId: 1, place: { branchId: 'main', slot }, plans, paths, years, forecastNumber: 1 }, (r) => {
  if (r.type === 'Progress') process.stderr.write(`${r.done}/${r.total} `);
  if (r.type === 'Forecast') result.run = r.run;
  if (r.type === 'Fault') throw new Error(r.message);
}, () => false, () => Date.now());
const done = result.run;
if (!done) throw new Error('no forecast');
const pct = (p: number): string => `${(p * 100).toFixed(1)}%`;
const lines = [`\nStep 5: ${plans.join(' vs ')}, ${done.done} pairs, ${years} years, seed ${done.seed}, ${Math.round((Date.now() - started) / 1000)} s`];
plans.forEach((name, i) => {
  const s = summarize(done.outcomes, i);
  lines.push(`${name}: missed meals ${s.missedMeals.k}/${s.missedMeals.n} (${pct(s.missedMeals.low)}-${pct(s.missedMeals.high)}), died out ${s.extinction.k}/${s.extinction.n}, population p10/p50/p90 ${s.population.p10}/${s.population.p50}/${s.population.p90}`);
});
const paired = compare(done.outcomes);
if (paired) lines.push(`dock-first minus hold-course, population p10/p50/p90 ${paired.population.p10}/${paired.population.p50}/${paired.population.p90}, missed food p50 ${paired.missedFood.p50}`);
console.log(lines.join('\n'));

import { tick, TICKS_PER_DAY } from '@civilarium/contracts';
import { compare, Forecast, holdCourse, horizonTick, percentile, scripted } from '@civilarium/lab';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

/**
 * A08 (TDD section 11): "Compare identical policies. Quantile sample [0,10,20]. All paired deltas zero. Percentiles 2,
 * 10 and 18." Identical policies here are one plan of play twice, under paired trial keys, from Aurel's day 330.
 */
export function a08Forecast(): void {
  const save = createVillage('aurel');
  runUntil(save, [], tick(330 * TICKS_PER_DAY), citizenRules);
  for (const plan of [holdCourse, scripted('dock-first')]) {
    const forecast = new Forecast(save, { seed: 'forecast:a08:1', plans: [plan, plan], paths: 20, until: horizonTick(save.tick, 1) });
    while (!forecast.finished) forecast.runChunk();
    const outcomes = forecast.outcomes();
    const paired = compare(outcomes);
    if (paired?.pairs !== 20) throw new Error(`${plan.name}: ${paired?.pairs ?? 0} pairs, not 20`);
    for (const [measure, found] of Object.entries(paired)) {
      if (typeof found !== 'object' || found === null) continue;
      if (found.p10 !== 0 || found.p50 !== 0 || found.p90 !== 0) throw new Error(`${plan.name}: paired ${measure} is not zero`);
    }
    // Not only the percentiles: every pair is the same path twice.
    for (const a of outcomes.filter((o) => o.plan === 0)) {
      const b = outcomes.find((o) => o.plan === 1 && o.index === a.index);
      if (JSON.stringify({ ...a, plan: 1 }) !== JSON.stringify(b)) throw new Error(`${plan.name}: trial ${a.index} differs between identical plans`);
    }
    // And the paths do vary between trials, so the zeros are not an accident of a fixed future.
    if (new Set(outcomes.map((o) => JSON.stringify({ ...o, index: 0, plan: 0 }))).size < 2) throw new Error(`${plan.name}: every trial ended the same`);
  }
  const found = [0.1, 0.5, 0.9].map((q) => percentile([0, 10, 20], q));
  if (found.join() !== '2,10,18') throw new Error(`percentiles of [0, 10, 20] are ${found.join(', ')}, not 2, 10, 18`);
}

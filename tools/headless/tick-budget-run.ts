import { mkdirSync, writeFileSync } from 'node:fs';
import { BUDGET, searchTime, tickTimes } from './tick-budget.ts';

// Phase 5 Task 10: `pnpm perf:ticks`. Aurel for three years and the crowded island for two, each tick timed. Phase 8
// Task 10 adds a rival game for five years and a month, through its first strategy search.
const results = [tickTimes('aurel', 1080), tickTimes('crowded', 720), tickTimes('rival', 1830)];
const lines = results.map((r) => `${r.island}: ${r.ticks} ticks, ${r.residents.start}→${r.residents.end} residents, `
  + `p50 ${r.p50.toFixed(2)} ms, p95 ${r.p95.toFixed(2)} ms (budget ${BUDGET.p95}), max ${r.max.toFixed(2)} ms (budget ${BUDGET.max}) `
  + `on day ${r.slowest.day} quarter ${r.slowest.quarter}: ${r.within ? 'within' : 'OVER'}`);
const search = searchTime();
lines.push(`rival search, all at once: ${search.ms.toFixed(1)} ms (budget 1000): ${search.within ? 'within' : 'OVER'}`);
mkdirSync('profiles', { recursive: true });
writeFileSync('profiles/ticks.json', `${JSON.stringify({ when: new Date().toISOString(), results, search }, null, 2)}\n`);
console.log(lines.join('\n'));
if (!results.every((r) => r.within) || !search.within) process.exitCode = 1;

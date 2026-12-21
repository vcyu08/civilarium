import { passiveRun, schoolRun, SEEDS } from './balance.ts';

// Phase 2 Task 14: prints the spread over 100 seeds. Run with `node tools/headless/balance-run.ts`.

const passive = SEEDS.map(passiveRun);
const school = SEEDS.map(schoolRun);
const spread = (values: readonly number[]): string => {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? 0;
  const mean = sorted.reduce((s, v) => s + v, 0) / Math.max(1, sorted.length);
  return `min ${at(0)}, 10% ${at(0.1)}, median ${at(0.5)}, 90% ${at(0.9)}, max ${sorted.at(-1) ?? 0}, mean ${mean.toFixed(2)}`;
};
const tally = (values: readonly number[]): string =>
  [...new Set(values)].sort((a, b) => a - b).map((v) => `${v}: ${values.filter((x) => x === v).length}`).join(', ');

const aurel = passive[0];
const aurelSchool = school[0];
console.log(`Aurel: ${aurel?.residents} residents and ${aurel?.seekers} job seekers on day 60; ${((aurel?.dryMissed ?? 0) / 1000).toFixed(3)} meals missed in the dry season.`);
console.log(`Aurel with a school: it stands on day ${aurelSchool?.schoolDay}; Elara moves ${aurelSchool?.elaraMoves} times by day 450, first after ${aurelSchool?.firstMoveAfter} days.`);
console.log(`\n${SEEDS.length} seeds, passive village:`);
console.log(`  residents on day 60: ${tally(passive.map((r) => r.residents))}`);
console.log(`  job seekers on day 60: ${tally(passive.map((r) => r.seekers))}`);
console.log(`  dry-season meals missed: ${spread(passive.map((r) => Math.round(r.dryMissed / 1000)))}`);
console.log(`  seeds missing any meal in the dry season: ${passive.filter((r) => r.dryMissed > 0).length}`);
const built = school.filter((r) => r.schoolDay !== null);
console.log(`\n${SEEDS.length} seeds, one path and a school queued on day 1:`);
console.log(`  school stands: ${built.length} seeds; day it stands: ${spread(built.map((r) => r.schoolDay ?? 0))}`);
console.log(`  Elara's moves from then to day 450: ${tally(built.map((r) => r.elaraMoves))}`);
console.log(`  seeds where she moves at least once: ${built.filter((r) => r.elaraMoves > 0).length}`);
const firsts = built.flatMap((r) => (r.firstMoveAfter === null ? [] : [r.firstMoveAfter]));
console.log(`  days from the school standing to her first move: ${spread(firsts)}`);

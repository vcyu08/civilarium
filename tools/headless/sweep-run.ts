import { mkdirSync, writeFileSync } from 'node:fs';
import { SEEDS } from './balance.ts';
import { SCRIPT_NAMES, sweepRun, VARIANTS, variantName } from './sweep.ts';

// Phase 5 Task 11: `node tools/headless/sweep-run.ts <variant index>` runs one variant: every script over 100 seeds.
// `pnpm sweep` runs all seven in parallel, then `node tools/headless/sweep-report.ts` reads them.
const index = Number(process.argv[2]);
const variant = VARIANTS[index];
if (!variant) throw new Error(`variant index 0 to ${VARIANTS.length - 1}`);
const runs = SCRIPT_NAMES.flatMap((script) => SEEDS.map((seed) => sweepRun(seed, script, variant)));
mkdirSync('reports/sweep', { recursive: true });
writeFileSync(`reports/sweep/${index}.json`, `${JSON.stringify({ variant: variantName(variant), runs })}\n`);
console.log(`${variantName(variant)}: ${runs.length} runs`);

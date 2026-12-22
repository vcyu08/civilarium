import type { ForecastRun, PlanName, PlanSummary, Share, Spread, SurvivorSpread } from '@civilarium/runtime/messages';
import { pairedSummary, planSummary } from '@civilarium/runtime/messages';
import { amount } from './words.ts';

// Phase 7 Task 7 (decisions 3 and 5; GDD "Compare two futures" step 5: "Show sample size, horizon, uncertainty and the
// share of paths that missed meals"; TDD M11 step 6: "Show seed, method, version, progress, canceled trials and elapsed
// time").

export const PLAN_NAMES: Readonly<Record<PlanName, string>> = {
  'hold-course': 'Hold course', 'farm-first': 'Farm first', 'dock-first': 'Dock first', 'school-first': 'School first', 'as-branch': 'As this branch did',
};

const NOT_READY = 'needs the approximate model, not yet calibrated';
/** Decision 3: exact runs serve 100 paths at 10 and 25 years; the rest wait for a calibrated cohort model (Task 6). */
export const PATHS: readonly { readonly paths: number; readonly ready: boolean; readonly why?: string }[] = [
  { paths: 100, ready: true }, { paths: 1000, ready: false, why: NOT_READY }, { paths: 10000, ready: false, why: NOT_READY },
];
export const HORIZONS: readonly { readonly years: number; readonly ready: boolean; readonly label: string; readonly why?: string }[] = [
  { years: 10, ready: true, label: '10 years' },
  { years: 25, ready: true, label: '25 years (exploratory)' },
  ...[50, 100, 500].map((years) => ({ years, ready: false, label: `${years} years`, why: NOT_READY })),
];

const percent = new Intl.NumberFormat('en', { maximumFractionDigits: 0 });
const tenths = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const pct = (fraction: number): string => `${percent.format(fraction * 100)}%`;
const shareText = (share: Share, what: string): string =>
  `${share.k} of ${share.n} ${what}: ${pct(share.p)} (95% interval ${percent.format(share.low * 100)}–${pct(share.high)})`;

type Measure = 'population' | 'food' | 'water' | 'timber' | 'knowledge' | 'missedFood';
const MEASURES: readonly { readonly key: Measure; readonly name: string }[] = [
  { key: 'population', name: 'Population' }, { key: 'food', name: 'Food coverage' }, { key: 'water', name: 'Water coverage' },
  { key: 'timber', name: 'Timber' }, { key: 'knowledge', name: 'Knowledge' }, { key: 'missedFood', name: 'Food missed' },
];

/** Coverage is kept in thousandths, goods in milliunits and people as a count; percentiles may fall between paths. */
const valueText = (key: Measure, value: number, signed: boolean): string => {
  const sign = signed && value > 0 ? '+' : value < 0 ? '−' : '';
  const size = Math.abs(value);
  if (key === 'food' || key === 'water') return `${sign}${tenths.format(size / 10)}${signed ? ' points' : '%'}`;
  if (key === 'population') return `${sign}${tenths.format(size)}`;
  return `${sign}${amount(Math.round(size))}`;
};

export interface Row { readonly measure: string; readonly cells: readonly [string, string, string]; readonly note: string }

const rowsOf = (pick: (key: Measure) => Spread | SurvivorSpread | null, signed: boolean, unit: string): Row[] =>
  MEASURES.map(({ key, name }) => {
    const found = pick(key);
    if (!found) return { measure: name, cells: ['—', '—', '—'], note: `survivors only: none ${unit === 'paths' ? 'survived' : 'where both survived'}` };
    const cells = [found.p10, found.p50, found.p90].map((v) => valueText(key, v, signed)) as [string, string, string];
    const count = `${found.n} ${unit}`;
    return { measure: name, cells, note: 'survivorsOnly' in found ? `survivors only, ${count}` : count };
  });

export interface ForecastReport {
  readonly title: string;
  readonly facts: readonly string[];
  readonly exploratory: boolean;
  readonly headline: string;
  readonly rows: readonly Row[];
  readonly plans: readonly { readonly name: string; readonly headline: string; readonly rows: readonly Row[] }[];
  readonly paired: { readonly caption: string; readonly rows: readonly Row[] } | null;
}

const headlineOf = (summary: PlanSummary): string =>
  `${shareText(summary.missedMeals, 'paths missed meals')}. ${shareText(summary.extinction, 'died out')}.`;

/** Null when the forecast was canceled before any path finished: there is nothing to summarize. */
export function forecastReport(run: ForecastRun, from: string): ForecastReport | null {
  if (run.done === 0) return null;
  const names = run.plans.map((p) => PLAN_NAMES[p.name]);
  const summaries = run.plans.map((_, plan) => planSummary(run.outcomes, plan));
  const seconds = Math.round(run.elapsedMs / 1000);
  const ran = run.canceledTrials > 0
    ? `Canceled: ${run.done} of ${run.paths} paths run, ${run.canceledTrials} trials not run. These results cover ${run.done} paths only.`
    : `${run.done} of ${run.paths} paths run, none canceled, in ${seconds} seconds.`;
  const planRows = summaries.map((s) => rowsOf((key) => s[key], false, 'paths'));
  const paired = run.plans.length === 2 ? pairedSummary(run.outcomes) : null;
  const [first, second] = names;
  return {
    title: `${names.join(' against ')}: ${run.done} paths over ${run.years} years from ${from}`,
    facts: [`Seed ${run.seed}. ${run.method === 'exact' ? 'Exact' : 'Approximate'} method, rules ${run.rulesVersion}.`, ran],
    exploratory: run.years > 10,
    headline: summaries[0] ? headlineOf(summaries[0]) : '',
    rows: planRows[0] ?? [],
    plans: summaries.map((s, i) => ({ name: names[i] ?? '', headline: headlineOf(s), rows: planRows[i] ?? [] })),
    paired: paired && {
      caption: `${second ?? ''} less ${first ?? ''}, trial by trial on the same weather and events (${paired.pairs} pairs).`,
      rows: rowsOf((key) => paired[key], true, 'pairs'),
    },
  };
}

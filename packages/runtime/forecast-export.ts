import { canonicalText } from '@civilarium/sim-core';
import type { ForecastRun, LabRequest } from './lab-protocol.ts';

// Phase 7 Task 10 (decision 6): "Export writes the result, its settings and its seed to a local JSON file, the same
// way saves are exported." Results are never written into a save; the file is the record, and the seed reproduces it.

const FORMAT = 'civilarium-forecast';
const VERSION = 1;

export function forecastFile(run: ForecastRun, from: string): { readonly fileName: string; readonly text: string } {
  return {
    fileName: `civilarium-forecast-${run.place.branchId}-${run.place.slot}-${run.forecastNumber}.json`,
    text: canonicalText({ format: FORMAT, version: VERSION, from, run }),
  };
}

export type ParsedForecast = { readonly ok: true; readonly run: ForecastRun; readonly from: string } | { readonly ok: false; readonly problem: string };

export function parseForecastFile(text: string): ParsedForecast {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return { ok: false, problem: 'not a Civilarium forecast' }; }
  if (typeof data !== 'object' || data === null || (data as { format?: unknown }).format !== FORMAT) return { ok: false, problem: 'not a Civilarium forecast' };
  const { version, run, from } = data as { version?: unknown; run?: unknown; from?: unknown };
  if (version !== VERSION) return { ok: false, problem: `forecast format ${String(version)} is newer than this game reads` };
  if (typeof run !== 'object' || run === null || typeof from !== 'string') return { ok: false, problem: 'the forecast is incomplete' };
  return { ok: true, run: run as ForecastRun, from };
}

/** The request that runs it again: the same save, plans, horizon and forecast number, for the whole pairs it kept. */
export const rerunRequest = (run: ForecastRun, jobId: number): Extract<LabRequest, { type: 'Forecast' }> => ({
  type: 'Forecast', jobId, place: run.place, plans: run.plans.map((p) => p.name), paths: run.done, years: run.years, forecastNumber: run.forecastNumber,
});

import type { Tick } from '@civilarium/contracts';
import type { PlanName, TrialOutcome } from '@civilarium/lab';
import type { Place } from './compare.ts';

// Phase 7 Task 3 (decision 4): the lab worker's messages. It runs beside the game's worker and only reads saves.

export type LabRequest =
  /** TDD M11: from one save, `paths` trials over `years` under one plan, or a paired comparison of two. */
  | {
      readonly type: 'Forecast'; readonly jobId: number; readonly place: Place; readonly plans: readonly PlanName[];
      readonly paths: number; readonly years: number;
      /** This forecast's number in that save, which with the save's hash makes the forecast seed (decision 1). */
      readonly forecastNumber: number;
    }
  | { readonly type: 'CancelJob'; readonly jobId: number };

/** TDD M11 step 6: "Show seed, method, version, progress, canceled trials and elapsed time." */
export interface ForecastRun {
  readonly jobId: number;
  readonly place: Place;
  /** With the save's checksum it makes the seed; kept so the forecast can be run again (Phase 7 Task 10). */
  readonly forecastNumber: number;
  readonly seed: string;
  readonly method: 'exact';
  readonly rulesVersion: string;
  readonly plans: readonly { readonly name: PlanName; readonly hash: string }[];
  readonly paths: number;
  readonly years: number;
  readonly until: Tick;
  /** Trial indices finished under every plan. Only whole pairs are kept. */
  readonly done: number;
  /** Trials not run because the forecast was canceled, counted once per plan. */
  readonly canceledTrials: number;
  /** Whole milliseconds. */
  readonly elapsedMs: number;
  readonly outcomes: readonly TrialOutcome[];
}

export type LabResponse =
  | { readonly type: 'Progress'; readonly jobId: number; readonly done: number; readonly total: number; readonly canceled?: true }
  | { readonly type: 'Forecast'; readonly run: ForecastRun }
  | { readonly type: 'Fault'; readonly jobId: number; readonly message: string };

import { rulesVersion } from '@civilarium/sim-core';
import { asBranch, Forecast, forecastSeed, holdCourse, horizonTick, scripted } from '@civilarium/lab';
import type { Plan, PlanName } from '@civilarium/lab';
import type { Command, LoggedCommand } from '@civilarium/contracts';
import type { LabRequest, LabResponse } from './lab-protocol.ts';
import type { SaveFile } from './saves.ts';

// Phase 7 Task 3 (decisions 3-6, TDD M11 step 6): the exact reference runner as a cancelable job.

const planFor = (name: PlanName, after: readonly LoggedCommand<Command>[]): Plan =>
  name === 'hold-course' ? holdCourse : name === 'as-branch' ? asBranch(after) : scripted(name);

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Runs one forecast. It reads the save and never writes. Before each chunk it waits a macrotask, so a CancelJob sent
 * meanwhile is seen; a canceled forecast reports the whole pairs it finished. `now` is the host's clock, read only to
 * report elapsed time; nothing it returns reaches a trial.
 */
export async function runForecastJob(
  file: SaveFile, request: Extract<LabRequest, { type: 'Forecast' }>, post: (response: LabResponse) => void,
  canceled: () => boolean, now: () => number,
): Promise<void> {
  const { jobId, place, plans: names, paths, years, forecastNumber } = request;
  try {
    const started = now();
    if (!Number.isSafeInteger(paths) || paths < 1) throw new RangeError('a forecast needs at least one path');
    if (!Number.isSafeInteger(years) || years < 1) throw new RangeError('a forecast looks at least a year ahead');
    const { save, commands, otherRules } = await file.peek(place.branchId, place.slot);
    if (otherRules !== null) throw new Error(`this save was made under rules ${otherRules}; continue it under these rules first`);
    const after = commands.slice(save.logCursor);
    const plans = names.map((name) => planFor(name, after));
    const seed = forecastSeed(save.checksum, forecastNumber);
    const until = horizonTick(save.tick, years);
    const forecast = new Forecast(save.snapshot, { seed, plans, paths, until });
    let stopped = false;
    while (!forecast.finished) {
      await new Promise((resolve) => { setTimeout(resolve, 0); });
      if (canceled()) {
        post({ type: 'Progress', jobId, done: forecast.done, total: paths, canceled: true });
        stopped = true;
        break;
      }
      forecast.runChunk();
      post({ type: 'Progress', jobId, done: forecast.done, total: paths });
    }
    post({
      type: 'Forecast',
      run: {
        jobId, place, forecastNumber, seed, method: 'exact', rulesVersion, plans: plans.map(({ name, hash }) => ({ name, hash })), paths, years, until,
        done: forecast.done, canceledTrials: stopped ? (paths - forecast.done) * plans.length : 0,
        elapsedMs: Math.round(now() - started), outcomes: forecast.outcomes(),
      },
    });
  } catch (error) {
    post({ type: 'Fault', jobId, message: messageOf(error) });
  }
}

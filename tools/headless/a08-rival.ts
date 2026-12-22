import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { compare, Forecast, holdCourse, horizonTick, trialSeed, trialWorld } from '@civilarium/lab';
import { canonicalText, createVillage, publicView, runSearch, runUntil, seedKey } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

/**
 * A08 in a rival game (Phase 8 Task 9): identical plans under paired trial keys give zero deltas, from a rival save on
 * day 1,710, over a year that holds the year-5 water review and the rival's first strategy search. Then the rival's
 * draws are shown to come from the trial key: the search a trial runs is the one that key gives, not the save's.
 */
export function a08Rival(): void {
  const save = createVillage('aurel', { rival: true });
  runUntil(save, [], tick(firstTickOfDay(gameDay(1710))), citizenRules);
  const seed = 'forecast:a08-rival:1';
  const forecast = new Forecast(save, { seed, plans: [holdCourse, holdCourse], paths: 20, until: horizonTick(save.tick, 1) });
  while (!forecast.finished) forecast.runChunk();
  const outcomes = forecast.outcomes();
  const paired = compare(outcomes);
  if (paired?.pairs !== 20) throw new Error(`${paired?.pairs ?? 0} pairs, not 20`);
  for (const [measure, found] of Object.entries(paired)) {
    if (typeof found !== 'object' || found === null) continue;
    if (found.p10 !== 0 || found.p50 !== 0 || found.p90 !== 0) throw new Error(`paired ${measure} is not zero`);
  }
  for (const a of outcomes.filter((o) => o.plan === 0)) {
    const b = outcomes.find((o) => o.plan === 1 && o.index === a.index);
    if (JSON.stringify({ ...a, plan: 1 }) !== JSON.stringify(b)) throw new Error(`trial ${a.index} differs between identical plans`);
  }
  if (new Set(outcomes.map((o) => JSON.stringify({ ...o, index: 0, plan: 0 }))).size < 2) throw new Error('every trial ended the same');

  // The search on day 1,800 in trials 0 and 1, against what each trial's key, and the save's, would give.
  const searchDay = tick(firstTickOfDay(gameDay(1801)) - 1);
  const searches = [0, 1].map((index) => {
    const world = trialWorld(save, seed, index);
    holdCourse.play(world, searchDay);
    const rival = world.rival;
    if (!rival) throw new Error('the trial lost its rival');
    const view = publicView(world);
    const fromTrial = canonicalText(runSearch(rival, view, seedKey(trialSeed(seed, index)), world.tick).search);
    const fromSave = canonicalText(runSearch(rival, view, seedKey(save.seed), world.tick).search);
    // The search starts at that month close and runs a fixed slice a tick (Task 10); five days covers it.
    holdCourse.play(world, tick(firstTickOfDay(gameDay(1806))));
    if (world.rival?.pending !== null) throw new Error(`trial ${index}: the search had not finished`);
    const held = world.rival?.searches.at(-1);
    if (canonicalText(held) !== fromTrial) throw new Error(`trial ${index}: the rival's search did not come from the trial key`);
    if (fromTrial === fromSave) throw new Error(`trial ${index}: the trial key and the save's give the same search, so the check proves nothing`);
    return fromTrial;
  });
  if (searches[0] === searches[1]) throw new Error('trials 0 and 1 ran the same search');
}

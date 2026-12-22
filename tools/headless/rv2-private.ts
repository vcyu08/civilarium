import { firstTickOfDay, gameDay, milliunits, permille, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { canonicalText, createVillage, drawKey, post, publicView, rivalChoice, runSearch, runUntil, stockAccount } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

/**
 * RV2 (Phase 8 decision 7 and the exit evidence "prove no rival reads private future state"), over a 20-year rival
 * game. On the boundary of every year's review, where the rival chooses (and every fifth year searches), everything
 * private is changed: every citizen's skills, ramps,
 * study and preferences; the research target; every policy; the construction queue's order; and whatever the player
 * would do next. The public view, and with it the rival's choice, search, next pool and genes, must not change. Then
 * one public input, the aquifer, is changed, and they must: the check can fail.
 *
 * The rival's own dice come from the world's draw key on its own stream (decision 10); no other stream is read. Future
 * commands cannot reach it because the rival decides on this boundary, before any command after it is applied.
 */
export function rv2Private(): void {
  const world = createVillage('aurel', { rival: true });
  for (let year = 1; year <= 20; year += 1) {
    // The last tick of the year's last day: the review, and every fifth year the search, run as it closes.
    runUntil(world, [], tick(firstTickOfDay(gameDay(year * 360 + 1)) - 1), citizenRules);
    checkBoundary(world, year === 5);
  }
}

function checkBoundary(world: World, alsoPublic: boolean): void {
  const decide = (w: World) => {
    const rival = w.rival;
    if (!rival) throw new Error('not a rival game');
    const view = publicView(w);
    return { view, choice: rivalChoice(rival.state.genes, view), search: runSearch(rival, view, drawKey(w), w.tick) };
  };
  const original = decide(world);

  const altered = structuredClone(world);
  altered.citizens = altered.citizens.map((c) => ({
    ...c, name: `${c.name} (changed)`, ramp: permille(1000), study: null, illnessUntil: null,
    skill: Object.fromEntries(Object.keys(c.skill).map((trade) => [trade, permille(1500)])) as typeof c.skill,
    weights: Object.fromEntries(Object.keys(c.weights).map((benefit, i) => [benefit, permille(i === 0 ? 1000 : 0)])) as typeof c.weights,
  }));
  altered.research = null;
  altered.policy = { ...altered.policy, foodReserveDays: 0, rationPercent: 100, tuitionGrant: 0, incomeTaxPercent: 30, forestFloorPercent: 0, extractionPermits: 0 };
  altered.pendingPolicy = {};
  altered.queue = [...altered.queue].reverse();
  const after = decide(altered);
  for (const part of ['view', 'choice', 'search'] as const) {
    if (canonicalText(after[part]) !== canonicalText(original[part])) throw new Error(`day ${original.view.day}: changing private state changed the rival's ${part}`);
  }
  if (!alsoPublic) return;

  // A public input does reach it: a fifth of the aquifer gone moves the view and the search's scores.
  const drained = structuredClone(world);
  post(drained, { causeId: 'rv2:test', transfers: [{ source: stockAccount('aquifer'), destination: 'external:rv2', commodity: 'water', quantity: milliunits(Math.floor(original.view.aquifer / 5)) }] });
  const moved = decide(drained);
  if (canonicalText(moved.view) === canonicalText(original.view) || canonicalText(moved.search.search.training) === canonicalText(original.search.search.training)) {
    throw new Error('changing the aquifer did not reach the rival: the check proves nothing');
  }
}

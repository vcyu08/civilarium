import { expect, test } from 'vitest';
import { dailyNeed } from '@civilarium/content';
import { firstTickOfDay, gameDay, tick, units } from '@civilarium/contracts';
import type { Command, World, WaterChoice } from '@civilarium/contracts';
import { applyCommand, createVillage, NEUTRAL_GENES, population, reviewDue, runUntil, stateHash, stockAccount } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 8 Task 3 (decisions 3 and 4): once a year, at the year's close, each side's choice to conserve or extract is
// reviewed and scored by M07, and it governs the next year's draws from the aquifer. Your choice is a command; a review
// with no new choice keeps the last.

const choose = (world: World, choice: WaterChoice): Command => ({ type: 'SetWaterChoice', seq: world.lastSequence + 1, tick: world.tick, choice });
const rivalOf = (world: World) => {
  if (!world.rival) throw new Error('not a rival game');
  return world.rival;
};
/** The tick boundary just before the close of day 360k, where play is held for the review. */
const beforeClose = (year: number) => tick(firstTickOfDay(gameDay(360 * year + 1)) - 1);

test('a rival game starts with both sides conserving, no reviews yet and each trusting the other at 0.5', () => {
  expect(createVillage('aurel', { rival: true }).rival).toEqual({
    waterRequest: units(20), choice: 'conserve', inForce: { mine: 'conserve', theirs: 'conserve' }, reviews: [], trust: { mine: 500, theirs: 500 },
    // Task 4's model: 20 people, Aurel's 1,200 food, the aquifer at 6,000 of 8,000, neutral genes.
    state: { people: 20, food: units(1200), wealth: 0, knowledge: 0, happiness: 1000, environment: 750, waterGot: 0, genes: NEUTRAL_GENES },
    // Task 5: no search has run yet.
    pool: [], searches: [], pending: null,
  });
});

test('the water choice is refused in an island game and taken in a rival game', () => {
  const island = createVillage('aurel');
  expect(applyCommand(island, choose(island, 'extract'), citizenRules)).toEqual({ ok: false, reason: 'no-rival' });
  const rival = createVillage('aurel', { rival: true });
  expect(applyCommand(rival, choose(rival, 'extract'), citizenRules)).toEqual({ ok: true });
  expect(rivalOf(rival).choice).toBe('extract');
  // It changes only the next review: this year's draws stay as they were.
  expect(rivalOf(rival).inForce).toEqual({ mine: 'conserve', theirs: 'conserve' });
});

test('play is held only on the boundary just before a year closes, and only in a rival game', () => {
  const world = createVillage('aurel', { rival: true });
  expect(reviewDue(world)).toBe(false);
  runUntil(world, [], beforeClose(1), citizenRules);
  expect(reviewDue(world)).toBe(true);
  expect(reviewDue(createVillage('aurel'))).toBe(false);
});

test('each review is scored, moves both trusts, and its choices govern the next year; a skipped one keeps the last', { timeout: 60_000 }, () => {
  const world = createVillage('aurel', { rival: true });
  runUntil(world, [], beforeClose(1), citizenRules);
  expect(applyCommand(world, choose(world, 'extract'), citizenRules)).toEqual({ ok: true });
  runUntil(world, [], tick(beforeClose(1) + 1), citizenRules);
  // PHASE-8 Task 4: until the rival model, the village upriver is reciprocal: it conserves first, then does what you
  // did in the year before. Year 1: you extract while it conserves, (6, 1); your trust of it rises, its of you falls.
  expect(rivalOf(world).reviews).toEqual([{ year: 1, mine: 'extract', theirs: 'conserve', scores: [6, 1], trust: { mine: 600, theirs: 400 } }]);
  expect(rivalOf(world).inForce).toEqual({ mine: 'extract', theirs: 'conserve' });
  // No new choice at the next review: yours stays extract, and it now answers in kind, (2, 2).
  runUntil(world, [], tick(beforeClose(2) + 1), citizenRules);
  expect(rivalOf(world).reviews.at(-1)).toEqual({ year: 2, mine: 'extract', theirs: 'extract', scores: [2, 2], trust: { mine: 480, theirs: 320 } });
});

test('conserving draws only the village\'s need; extracting 150% of it; the village upriver the same of its 20', () => {
  // The well's own day, uncapped, is what it makes in an island game on the same day.
  const island = createVillage('aurel');
  runUntil(island, [], firstTickOfDay(gameDay(2)), citizenRules);
  const made = island.ledger.filter((e) => e.source === 'external:well').reduce((s, e) => s + e.quantity, 0);
  const need = dailyNeed.water * population(island);
  const day = (mine: WaterChoice, theirs: WaterChoice) => {
    const world = createVillage('aurel', { rival: true });
    rivalOf(world).inForce = { mine, theirs };
    runUntil(world, [], firstTickOfDay(gameDay(2)), citizenRules);
    const draws = world.ledger.filter((e) => e.source === stockAccount('aquifer'));
    return {
      village: draws.filter((e) => e.causeId.startsWith('building:')).reduce((s, e) => s + e.quantity, 0),
      upriver: draws.filter((e) => e.causeId === 'rival:water').reduce((s, e) => s + e.quantity, 0),
    };
  };
  expect(day('conserve', 'conserve')).toEqual({ village: Math.min(made, need), upriver: units(20) });
  expect(day('extract', 'extract')).toEqual({ village: Math.min(made, (need * 3) / 2), upriver: units(30) });
  // So the caps bite on Aurel's first day: one well makes more than its founders drink.
  expect(made).toBeGreaterThan(need);
});

test('the review is part of the state, so a replay with the same commands reaches the same hash', { timeout: 60_000 }, () => {
  const run = () => {
    const world = createVillage('aurel', { rival: true });
    runUntil(world, [{ tick: beforeClose(1), command: { type: 'SetWaterChoice', seq: 1, tick: beforeClose(1), choice: 'extract' } }], tick(beforeClose(1) + 8), citizenRules);
    return world;
  };
  const [a, b] = [run(), run()];
  expect(rivalOf(a).reviews).toHaveLength(1);
  expect(stateHash(a)).toBe(stateHash(b));
});

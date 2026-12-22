import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Genes } from '@civilarium/contracts';
import { adopts, advance, createVillage, drawKey, GENE_NAMES, M12, NEUTRAL_GENES, projectGenes, publicView, runSearch, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 8 Task 5 (decision 6; TDD M12): every five years the village upriver scores 16 variants on 8 training seeds over
// ten years in its own model, tests the best on 8 held-out seeds and adopts it only on a mean gain above 0.02 without
// worse survival. Scores are in thousandths.

const afterYear = (year: number) => tick(firstTickOfDay(gameDay(year * 360 + 1)));
/** Task 10 spreads a search over the ticks after the review (TDD section 10); five days covers it. */
const searched = (year: number) => tick(firstTickOfDay(gameDay(year * 360 + 6)));

test('spending genes are projected onto the budget their neutral values fill; the others are left alone', () => {
  expect(projectGenes(NEUTRAL_GENES)).toEqual(NEUTRAL_GENES);
  const greedy: Genes = { ...NEUTRAL_GENES, research: 1000, trade: 1000, farming: 1000, automation: 1000, services: 1000, risk: 900 };
  // Five genes of 1 make 5 against a budget of 2.5, so each is halved; risk is not spending.
  expect(projectGenes(greedy)).toEqual({ ...greedy, research: 500, trade: 500, farming: 500, automation: 500, services: 500 });
  // Within the budget nothing moves.
  const lean: Genes = { ...NEUTRAL_GENES, research: 100, farming: 900 };
  expect(projectGenes(lean)).toEqual(lean);
});

test('a winner is adopted only on a mean held-out gain above 0.02 without worse survival; ties keep the incumbent', () => {
  const run = (score: number, survival: number) => ({ score, survival });
  expect(adopts([run(530, 1000), run(530, 1000)], [run(500, 1000), run(500, 1000)])).toBe(true);
  // A gain of exactly 0.02 is not above it.
  expect(adopts([run(520, 1000)], [run(500, 1000)])).toBe(false);
  // A large gain with worse survival on any seed's mean is refused.
  expect(adopts([run(700, 900), run(700, 1000)], [run(500, 1000), run(500, 1000)])).toBe(false);
  expect(adopts([run(500, 1000)], [run(500, 1000)])).toBe(false);
});

test('at the close of year 5 the rival searches: 16 variants, 8 training and 8 held-out seeds, the TDD\'s rule kept', { timeout: 120_000 }, () => {
  const world = createVillage('aurel', { rival: true });
  runUntil(world, [], afterYear(4), citizenRules);
  expect(world.rival?.searches).toEqual([]);
  runUntil(world, [], searched(5), citizenRules);
  const rival = world.rival;
  if (!rival) throw new Error('not a rival game');
  const [search] = rival.searches;
  if (!search) throw new Error('no search at year 5');
  expect(search.year).toBe(5);
  expect(search.training).toHaveLength(16);
  expect(search.heldOut.winner).toHaveLength(8);
  expect(search.heldOut.incumbent).toHaveLength(8);
  // The adopted genes are the winner's exactly when the rule says so, and the incumbent's otherwise.
  expect(search.adopted).toBe(adopts(search.heldOut.winner, search.heldOut.incumbent));
  expect(rival.state.genes).toEqual(search.adopted ? search.winner : NEUTRAL_GENES);
  // The next generation: 16 genomes within bounds and within the budget, its two elites first.
  expect(rival.pool).toHaveLength(16);
  for (const genes of rival.pool) {
    for (const name of GENE_NAMES) {
      expect(genes[name]).toBeGreaterThanOrEqual(0);
      expect(genes[name]).toBeLessThanOrEqual(1000);
    }
    expect(projectGenes(genes)).toEqual(genes);
  }
});

test('the whole search replays to the same genes and the same state', { timeout: 120_000 }, () => {
  const run = () => {
    const world = createVillage('aurel', { rival: true });
    runUntil(world, [], searched(5), citizenRules);
    return world;
  };
  const [a, b] = [run(), run()];
  expect(a.rival?.state.genes).toEqual(b.rival?.state.genes);
  expect(a.rival?.pool).toEqual(b.rival?.pool);
  expect(stateHash(a)).toBe(stateHash(b));
});

test('a forecast trial searches on its own key, so its rival can differ from the live one', { timeout: 120_000 }, () => {
  const live = createVillage('aurel', { rival: true });
  runUntil(live, [], afterYear(4), citizenRules);
  const trial = { ...structuredClone(live), drawSeed: 'forecast:test:1#trial:0' };
  runUntil(live, [], searched(5), citizenRules);
  runUntil(trial, [], searched(5), citizenRules);
  expect(trial.rival?.searches[0]?.training).not.toEqual(live.rival?.searches[0]?.training);
});

test('the search is spread over the ticks after the review, a fixed slice a tick, and decides as the one-shot search does', { timeout: 120_000 }, () => {
  const world = createVillage('aurel', { rival: true });
  // The last tick of day 1,800, whose month close starts the search.
  runUntil(world, [], tick(afterYear(5) - 1), citizenRules);
  const before = world.rival;
  if (!before) throw new Error('not a rival game');
  const reference = runSearch(before, publicView(world), drawKey(world), world.tick);
  advance(world, citizenRules);
  // 16 × 8 training runs and 2 × 8 held-out runs, M12.runsPerTick a tick.
  const runs = M12.variants * M12.trainingSeeds + 2 * M12.heldOutSeeds;
  let ticks = 0;
  let done = (world.rival?.pending?.training.length ?? 0) + (world.rival?.pending?.heldOut.length ?? 0);
  expect(world.rival?.pending).not.toBeNull();
  expect(done).toBe(0);
  while (world.rival?.pending) {
    advance(world, citizenRules);
    ticks += 1;
    const now = (world.rival.pending?.training.length ?? runs) + (world.rival.pending?.heldOut.length ?? 0);
    expect(now - done).toBeLessThanOrEqual(M12.runsPerTick);
    done = world.rival.pending ? now : runs;
  }
  expect(ticks).toBe(Math.ceil(runs / M12.runsPerTick));
  expect(world.rival?.searches).toEqual([reference.search]);
  expect(world.rival?.pool).toEqual(reference.pool);
  expect(world.rival?.state.genes).toEqual(reference.genes);
});

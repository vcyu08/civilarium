import { units } from '@civilarium/contracts';
import type { RivalState } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { NEUTRAL_GENES, simulateRival } from '../index.ts';
import type { PublicView } from '../index.ts';

// The designer's decision after the Phase 9 rival sweep: the rival's strategy search models the aquifer's floor as the
// game keeps it, so its ten-year runs ration at 25% where the game does, rather than draining to nothing.

const start: RivalState = {
  people: 40, food: units(1200), wealth: 0, knowledge: 0, happiness: 1000, environment: 750, waterGot: 0, genes: NEUTRAL_GENES,
};
// A player of 200 who conserves asks 200 a day, twice what the aquifer can regrow at best (100 a day).
const view: PublicView = {
  day: 1800, yourPopulation: 200, yourFood: 1000, yourWater: 1000, aquifer: units(6000), aquiferShare: 750, weather: 1000,
  reviews: [], trust: { mine: 500, theirs: 500 },
};

test('the search\'s model never draws the aquifer below a quarter of its capacity', () => {
  const run = simulateRival(start, NEUTRAL_GENES, view, units(6000), Array.from({ length: 120 }, () => 1000));
  // Each month's ecology is the aquifer's share at its close: never under 250, so 120 months sum to at least 30,000.
  expect(run.ecology).toBeGreaterThanOrEqual(250 * 120);
  // Rationed at the floor, the rival goes short of water and shrinks, but the aquifer is still there.
  expect(run.alive).toBeLessThanOrEqual(120);
});

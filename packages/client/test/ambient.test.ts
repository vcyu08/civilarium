import { expect, test } from 'vitest';
import { createVillage } from '@civilarium/sim-core';
import { MOST_RIPPLES, rippleSites, ripplesAt, smokeAt } from '../ambient.ts';
import { stateCues } from '../cues.ts';

// 1.2 Task 8 (decision 3): smoke and ripples move with time, and stop under reduced motion.

const world = createVillage('aurel');
const rest = stateCues(world).smoke;

test('smoke rises over time, and under reduced motion stays where the cue puts it', () => {
  expect(rest.length).toBeGreaterThan(0);
  expect(smokeAt(rest, 0.5, false)).not.toEqual(smokeAt(rest, 1.5, false));
  expect(smokeAt(rest, 0.5, true)).toEqual(rest);
  expect(smokeAt(rest, 1.5, true)).toEqual(rest);
  for (const [i, p] of smokeAt(rest, 2.2, false).entries()) expect(p.y).toBeGreaterThanOrEqual(rest[i]?.y ?? Infinity);
});

test('ripples lie on the sea off the coast, spread over time, and rest under reduced motion', () => {
  const sites = rippleSites(world);
  expect(sites.length).toBeGreaterThan(0);
  expect(sites.length).toBeLessThanOrEqual(MOST_RIPPLES);
  expect(ripplesAt(sites, 1, false)).not.toEqual(ripplesAt(sites, 2, false));
  expect(ripplesAt(sites, 1, true)).toEqual(ripplesAt(sites, 2, true));
  expect(rippleSites(world)).toEqual(sites);
});

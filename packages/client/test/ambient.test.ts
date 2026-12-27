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

// Item 4 of the Three.js review: smoke thins as it rises, and the resting smoke under reduced motion is solid.
test('smoke fades as it rises, and rests unfaded under reduced motion', () => {
  const rising = smokeAt(rest, 0.4, false);
  const higher = smokeAt(rest, 1.4, false);
  for (const [i, p] of rising.entries()) {
    const later = higher[i];
    if (!later) continue;
    expect(p.fade).toBeGreaterThan(0.2);
    expect(p.fade).toBeLessThanOrEqual(1);
    if (later.y > p.y) expect(later.fade).toBeLessThan(p.fade ?? 0);
  }
  for (const p of smokeAt(rest, 1.4, true)) expect(p.fade ?? 1).toBe(1);
});

import { expect, test } from 'vitest';
import { Profile, profileWanted } from '../profile.ts';

// Phase 5 Task 10, TDD section 10: frame times, worker lag, save size and peak memory, logged locally.

test('a profile reports frame times, frames over budget, worker lag and peak memory', () => {
  const profile = new Profile(1000);
  let now = 1000;
  // 100 frames at 60 fps, then one stall of 50 ms.
  for (let i = 0; i < 100; i += 1) { now += 1000 / 60; profile.frame(now); }
  now += 50;
  profile.frame(now);
  for (const lag of [0, 0, 1, 3, 0]) profile.packet(lag);
  profile.memory(40_000_000);
  profile.memory(55_000_000);
  profile.memory(50_000_000);
  const s = profile.summary(now, 123_456);
  expect(s.frames).toBe(101);
  expect(s.frameMs.p50).toBeCloseTo(16.67, 1);
  expect(s.frameMs.max).toBeCloseTo(50, 5);
  expect(s.overBudget).toEqual({ desktop: 1, touch: 1 });
  expect(s.fps).toBeCloseTo(101 / ((now - 1000) / 1000), 3);
  expect(s.lagTicks).toEqual({ p95: 3, max: 3, packets: 5 });
  expect(s.peakHeapBytes).toBe(55_000_000);
  expect(s.saveBytes).toBe(123_456);
  expect(s.seconds).toBeCloseTo((now - 1000) / 1000, 5);
});

test('a profile with no memory reading says so, and profiling is opt-in by the address', () => {
  const s = new Profile(0).summary(1000, 0);
  expect([s.frames, s.peakHeapBytes, s.lagTicks.max]).toEqual([0, null, 0]);
  expect(profileWanted('?profile')).toBe(true);
  expect(profileWanted('?greybox&profile=1')).toBe(true);
  expect(profileWanted('')).toBe(false);
  expect(profileWanted('?greybox')).toBe(false);
});

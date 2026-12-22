import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { DEFAULT_SETTINGS, parseSettings, settingsText } from '../settings.ts';
import { mix, soundscape } from '../sound-plan.ts';

// Phase 9 Task 4 (decision 3): sound reads the world and never writes to it. The ambience follows the speed and the
// season; the sliders and mute are kept on this device.

/** Freezes the whole world, so a write anywhere throws. */
function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const field of Object.values(value)) frozen(field);
  }
  return value;
}

test('a game played with sound on reaches the same state as with sound off', { timeout: 60_000 }, () => {
  const end = firstTickOfDay(gameDay(400));
  const silent = createVillage('aurel');
  runUntil(silent, [], end, citizenRules);
  const heard = createVillage('aurel');
  let listened = 0;
  // Every day, the sound reads the world at each speed, as the game does while it plays. Every 20th day it reads a
  // frozen copy, so any write at all would throw.
  for (let day = 2; day <= 400; day += 1) {
    runUntil(heard, [], firstTickOfDay(gameDay(day)), citizenRules);
    const copy = day % 20 === 0 ? frozen(structuredClone(heard)) : heard;
    for (const speed of [null, 1, 5, 20] as const) { mix(DEFAULT_SETTINGS, soundscape(copy, speed)); listened += 1; }
    if (copy !== heard) expect(stateHash(copy)).toBe(stateHash(heard));
  }
  expect(listened).toBe(399 * 4);
  expect(stateHash(heard)).toBe(stateHash(silent));
});

test('the ambience follows the season and the speed: windier and drier in the dry season, quieter and idle when paused', () => {
  const world: World = createVillage('aurel');
  const wet = soundscape(world, 1);
  runUntil(world, [], tick(firstTickOfDay(gameDay(365))), citizenRules);
  const dry = soundscape(world, 1);
  expect(dry.wind).toBeGreaterThan(wet.wind);
  expect(dry.water).toBeLessThan(wet.water);
  const paused = soundscape(world, null);
  expect(paused.work).toBe(0);
  expect(paused.workEvery).toBeNull();
  expect(paused.wind).toBeLessThan(dry.wind);
  // Work knocks come faster as the days go faster.
  expect([1, 5, 20].map((s) => soundscape(world, s as 1 | 5 | 20).workEvery)).toEqual([1.2, 0.6, 0.3]);
});

test('the sliders scale music and ambience, the mute silences everything, bells included', () => {
  const scape = soundscape(createVillage('aurel'), 1);
  const full = mix({ ...DEFAULT_SETTINGS, sound: { muted: false, music: 100, ambience: 100 } }, scape);
  const half = mix({ ...DEFAULT_SETTINGS, sound: { muted: false, music: 50, ambience: 0 } }, scape);
  expect(half.music).toBeCloseTo(full.music / 2);
  expect([half.wind, half.water, half.work]).toEqual([0, 0, 0]);
  expect(half.bell).toBe(full.bell);
  expect(mix({ ...DEFAULT_SETTINGS, sound: { muted: true, music: 100, ambience: 100 } }, scape))
    .toEqual({ master: 0, music: full.music, wind: full.wind, water: full.water, work: full.work, workEvery: full.workEvery, bell: full.bell });
});

test('settings are kept as written; nothing written, or something damaged, gives the defaults', () => {
  const mine = { ...DEFAULT_SETTINGS, sound: { muted: true, music: 10, ambience: 85 } };
  expect(parseSettings(settingsText(mine))).toEqual(mine);
  expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  for (const bad of ['nope', '{"version":1,"sound":{"muted":false,"music":101,"ambience":5}}', '{"version":1,"sound":{"muted":"no","music":1,"ambience":5}}']) {
    expect(parseSettings(bad)).toEqual(DEFAULT_SETTINGS);
  }
  expect(DEFAULT_SETTINGS.sound).toEqual({ muted: false, music: 30, ambience: 60 });
});

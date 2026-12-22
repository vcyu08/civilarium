import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { asBranch, holdCourse, scripted, SCRIPT_PLANS } from '../plans.ts';
import { trialWorld } from '../trial.ts';

// Phase 7 Task 2 (decision 2): five named, hashed plans of play, each issuing commands only at tick boundaries.

const DAY = 4;
const copy = (world: World): World => JSON.parse(JSON.stringify(world)) as World;
let saved: World | null = null;
const before = (): World => {
  if (!saved) { saved = createVillage('aurel'); runUntil(saved, [], tick(330 * DAY), citizenRules); }
  return saved;
};
const NAMES = ['farm-first', 'dock-first', 'school-first'] as const;

test('every plan has its name and a hash that differs from every other plan', () => {
  const plans = [holdCourse, ...NAMES.map(scripted), asBranch([])];
  expect(plans.map((p) => p.name)).toEqual(['hold-course', 'farm-first', 'dock-first', 'school-first', 'as-branch']);
  expect(new Set(plans.map((p) => p.hash)).size).toBe(5);
  expect(scripted('dock-first').hash).toBe(scripted('dock-first').hash);
  expect(asBranch([{ tick: tick(1400), command: { type: 'SetSpeed' } as never }]).hash).not.toBe(asBranch([]).hash);
});

test('the sweep and the plans share one set of scripts', () => {
  expect(SCRIPT_PLANS['school-first'].builds).toEqual(['school', 'granary']);
  expect(SCRIPT_PLANS['dock-first'].builds[0]).toBe('dock');
});

test('holding course issues nothing and plays exactly as a run with no commands', () => {
  const world = copy(before());
  expect(holdCourse.play(world, tick(360 * DAY))).toEqual([]);
  const plain = copy(before());
  runUntil(plain, [], tick(360 * DAY), citizenRules);
  expect(stateHash(world)).toBe(stateHash(plain));
});

for (const name of NAMES) {
  test(`${name} issues its commands at dawns only, and they replay to the same world`, { timeout: 60_000 }, () => {
    const world = trialWorld(before(), 'forecast:plans:1', 0);
    const start = copy(world);
    const issued = scripted(name).play(world, tick(420 * DAY));
    expect(issued.length).toBeGreaterThan(0);
    for (const { tick: at, command } of issued) {
      expect(at).toBe(firstTickOfDay(gameDay(Math.floor(at / DAY) + 1)));
      expect(command.tick).toBe(at);
    }
    // The issued commands are ordinary logged commands: replaying them reaches the very same state.
    runUntil(start, issued, tick(420 * DAY), citizenRules);
    expect(stateHash(start)).toBe(stateHash(world));
  });
}

test('a save made mid-day waits for the next dawn', () => {
  const world = copy(before());
  runUntil(world, [], tick(330 * DAY + 2), citizenRules);
  const issued = scripted('dock-first').play(world, tick(332 * DAY));
  expect(issued.every((e) => e.tick === tick(331 * DAY))).toBe(true);
});

import { firstTickOfDay, gameDay, permille, tick } from '@civilarium/contracts';
import type { Citizen, World } from '@civilarium/contracts';
import { createVillage, fillJobs, runUntil } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { die } from '../death.ts';
import { rampUp } from '../ramp.ts';
import { citizenRules } from '../rules.ts';

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

test('M14: ramp rises 0.1 every 30 days after the hire, to 1.0', () => {
  const world = createVillage('aurel');
  // Elara dies on day 1; Bram, the first idle founder, takes her place at ramp 0.6.
  die(world, named(world, 'Elara').id);
  fillJobs(world);
  // An illness would not reset his ramp: he keeps his job while sick.
  const rampOn = (day: number) => {
    runUntil(world, [], tick(firstTickOfDay(gameDay(day)) + 1), citizenRules);
    return named(world, 'Bram').ramp;
  };
  expect(named(world, 'Bram').hiredDay).toBe(1);
  expect(rampOn(30)).toBe(600);
  expect(rampOn(31)).toBe(700);
  expect(rampOn(60)).toBe(700);
  expect(rampOn(61)).toBe(800);
  expect(rampOn(91)).toBe(900);
  expect(rampOn(121)).toBe(1000);
  expect(rampOn(151)).toBe(1000);
  expect(named(world, 'Bram').hiredDay).toBe(1);
});

test('a ramp rises only on whole 30-day steps from its own hire day', () => {
  const world = createVillage('aurel');
  world.tick = firstTickOfDay(gameDay(45));
  world.citizens = world.citizens.map((c) => (c.name === 'Joss' ? { ...c, ramp: permille(600), hiredDay: gameDay(15) } : c));
  rampUp(world);
  expect(named(world, 'Joss').ramp).toBe(700);
  world.tick = firstTickOfDay(gameDay(46));
  rampUp(world);
  expect(named(world, 'Joss').ramp).toBe(700);
});

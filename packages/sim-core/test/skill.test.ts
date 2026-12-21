import { recipes } from '@civilarium/content';
import { dayOfTick, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Building, Citizen, World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { runUntil } from '../clock.ts';
import { dailyOutput, LABOR_PER_MINUTE } from '../production.ts';
import { laborAt, rampUp } from '../skill.ts';
import { fillJobs } from '../staffing.ts';
import { createVillage, villageRules } from '../village.ts';
import { depart, workersAt } from './building.ts';

const farmOf = (world: World): Building => {
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  return farm;
};
const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const farmYield = (world: World, carried = 0) => {
  const farm = farmOf(world);
  return dailyOutput(recipes.farm, farm.assignedIds.length, dayOfTick(world.tick), carried, laborAt(world, farm));
};
/** Runs through the dawn of `day`, when ramps rise and places fill. */
const throughDawnOf = (world: World, day: number) => runUntil(world, [], tick(firstTickOfDay(gameDay(day)) + 1), villageRules);

/** Elara leaves the farm and the lowest-numbered idle adult, Bram, of average skill, takes her place on day 1. */
function newcomerInElarasPlace(): { world: World; bram: Citizen } {
  const world = createVillage('aurel');
  depart(world, [named(world, 'Elara').id]);
  fillJobs(world);
  const bram = named(world, 'Bram');
  expect(workersAt(world, 'farm')).toContain(bram.id);
  return { world, bram };
}

test('M14: the founding farm has L = 4 and yields exactly 24', () => {
  const world = createVillage('aurel');
  expect(laborAt(world, farmOf(world))).toBe((1300 + 3 * 900) * 1000 * 480);
  expect(farmYield(world)).toEqual({ quantity: 24_000, remainder: 0 });
});

test('without Elara the farm has L = 2.7 and yields 19.334', () => {
  const world = createVillage('aurel');
  depart(world, [named(world, 'Elara').id]);
  expect(laborAt(world, farmOf(world))).toBe(3 * 900 * 1000 * 480);
  expect(farmYield(world).quantity).toBe(19_334);
});

test('a newcomer of average skill in her place starts at ramp 0.6, hired today, and the farm yields 21.590', () => {
  const { world, bram } = newcomerInElarasPlace();
  expect(bram.skill.farming).toBe(1000);
  expect(bram.ramp).toBe(600);
  expect(bram.hiredDay).toBe(1);
  expect(farmYield(world).quantity).toBe(21_590);
});

test('ramp rises 0.1 every 30 days after the hire, to 1.0', () => {
  const { world, bram } = newcomerInElarasPlace();
  const rampOn = (day: number) => {
    throughDawnOf(world, day);
    return named(world, 'Bram').ramp;
  };
  expect(rampOn(30)).toBe(600);
  expect(rampOn(31)).toBe(700);
  expect(rampOn(60)).toBe(700);
  expect(rampOn(61)).toBe(800);
  expect(rampOn(91)).toBe(900);
  expect(rampOn(121)).toBe(1000);
  expect(rampOn(151)).toBe(1000);
  expect(named(world, 'Bram').hiredDay).toBe(bram.hiredDay);
});

test('at full ramp the farm yields 22.993 a day: 22.992 on the first day, the rest carried', () => {
  const { world } = newcomerInElarasPlace();
  throughDawnOf(world, 121);
  expect(named(world, 'Bram').ramp).toBe(1000);
  expect(laborAt(world, farmOf(world))).toBe((3 * 900 + 1000) * 1000 * 480);
  expect(farmYield(world).quantity).toBe(22_992);
  // 24 × 0.925^0.55 = 22.99266 a day, so a thousand days give 22,992.658.
  let carried = 0;
  let total = 0;
  for (let day = 0; day < 1000; day++) {
    const made = farmYield(world, carried);
    total += made.quantity;
    carried = made.remainder;
  }
  expect(total).toBe(22_992_658);
});

test('a ramp rises only on whole 30-day steps from its own hire day', () => {
  const world = createVillage('aurel');
  world.tick = firstTickOfDay(gameDay(45));
  world.citizens = world.citizens.map((c) => (c.name === 'Joss' ? { ...c, ramp: 600 as Citizen['ramp'], hiredDay: gameDay(15) } : c));
  rampUp(world);
  expect(named(world, 'Joss').ramp).toBe(700);
  world.tick = firstTickOfDay(gameDay(46));
  rampUp(world);
  expect(named(world, 'Joss').ramp).toBe(700);
});

test('founders start at full ramp, hired on day 1; job seekers have no hire day', () => {
  const world = createVillage('aurel');
  for (const c of world.citizens) expect(c.hiredDay).toBe(c.workplaceId === null ? null : 1);
});

test('flat recipes count work-minutes only: a well keeper at ramp 0.6 still draws 32 (PHASE-3)', () => {
  const world = createVillage('aurel');
  const well = world.buildings.find((b) => b.type === 'well');
  if (!well) throw new Error('no well');
  world.citizens = world.citizens.map((c) => (well.assignedIds.includes(c.id) ? { ...c, ramp: 600 as Citizen['ramp'] } : c));
  expect(laborAt(world, well)).toBe(480 * LABOR_PER_MINUTE);
  expect(dailyOutput(recipes.well, 1, gameDay(1), 0, laborAt(world, well)).quantity).toBe(32_000);
});

import { recipes } from '@civilarium/content';
import { dayOfTick, gameDay, permille } from '@civilarium/contracts';
import type { Building, Citizen, World } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { dailyOutput, LABOR_PER_MINUTE } from '../production.ts';
import { laborAt } from '../skill.ts';
import { fillJobs } from '../staffing.ts';
import { createVillage } from '../village.ts';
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

test('at full ramp the farm yields 22.993 a day: 22.992 on the first day, the rest carried', () => {
  const { world, bram } = newcomerInElarasPlace();
  world.citizens = world.citizens.map((c) => (c.id === bram.id ? { ...c, ramp: permille(1000) } : c));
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

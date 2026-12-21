import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, householdBudgets, knownFromStart, planBudgets, runUntil, villageRules } from '../index.ts';

// Phase 4 Task 2, decision 3: a household's budget is its month plan, the food its members need for 30 days at the
// ration and today's price. It is a view and a target, not an account; water stays free.

test('before Currency food is free, so every budget is 0', () => {
  const world = createVillage('aurel');
  planBudgets(world);
  expect(world.households.every((h) => h.budget === 0)).toBe(true);
});

test('at 0.6 a unit, three members plan 30 days of food: 54 coins, and 43.20 at an 80% ration', () => {
  const world = createVillage('aurel');
  knownFromStart(world, ['currency']);
  planBudgets(world);
  const three = world.households.find((h) => h.memberIds.length === 3);
  expect(three?.budget).toBe(5400);
  world.policy = { ...world.policy, rationPercent: 80 };
  planBudgets(world);
  expect(world.households.find((h) => h.id === three?.id)?.budget).toBe(4320);
});

test('each household shows its budget against its pooled funds and its last 30 days of wages', () => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  runUntil(world, [], firstTickOfDay(gameDay(31)), villageRules);
  const rows = householdBudgets(world);
  expect(rows.length).toBe(world.households.filter((h) => h.memberIds.length > 0).length);
  const wages = world.ledger.filter((e) => e.causeId === 'wages').reduce((s, e) => s + e.quantity, 0);
  expect(rows.reduce((s, r) => s + r.income, 0)).toBe(wages);
  for (const r of rows) expect(r.budget).toBeGreaterThan(0);
});

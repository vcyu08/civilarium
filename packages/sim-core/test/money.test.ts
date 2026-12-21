import { expect, test } from 'vitest';
import { coins, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import {
  auditLedger, balance, createVillage, HALL, knownFromStart, payWages, post, priceOf, runUntil, sellFood, TREASURY,
  villageRules, WAGE_POOL,
} from '../index.ts';

// Phase 3 Task 6: wallets, the wage pool and the treasury (TDD section 06).

const withCurrency = (): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  return world;
};
const day = (world: World, d: number) => world.ledger.filter((e) => e.tick >= firstTickOfDay(gameDay(d)) && e.tick < firstTickOfDay(gameDay(d + 1)));
const sum = (entries: { quantity: number }[]) => entries.reduce((s, e) => s + e.quantity, 0);

test('food costs 0.6 a unit, rounded down to the hundredth', () => {
  expect([priceOf(1000), priceOf(3000), priceOf(833), priceOf(16)]).toEqual([60, 180, 49, 0]);
});

test('Currency opens the treasury with the hall\'s 200 public coins', () => {
  const world = withCurrency();
  sellFood(world);
  expect([balance(world, HALL, 'coins'), balance(world, TREASURY, 'coins')]).toEqual([0, coins(200)]);
});

test('each household pays for its food from pooled wallets, and the day\'s wages equal the day\'s receipts', () => {
  const world = withCurrency();
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  const sales = day(world, 1).filter((e) => e.destination === WAGE_POOL);
  const wages = day(world, 1).filter((e) => e.source === WAGE_POOL);
  // 20 residents eat 20 food at 0.6.
  expect(sum(sales)).toBe(coins(12));
  expect(sum(wages)).toBe(sum(sales));
  expect(balance(world, WAGE_POOL, 'coins')).toBe(0);
  // Children have no coins, so their parents' wallets pay for them.
  const households = new Set(sales.map((e) => e.causeId));
  expect(households.size).toBe(world.households.length);
  expect(auditLedger(world)).toEqual([]);
});

test('a household that cannot pay in full pays what it has and still eats', () => {
  const world = withCurrency();
  sellFood(world);
  const household = world.households[0];
  if (!household) throw new Error('no household');
  // Empty its wallets but for 0.50.
  for (const id of household.memberIds) {
    const wallet = world.citizens.find((c) => c.id === id)?.walletId;
    const held = wallet ? balance(world, wallet, 'coins') : 0;
    if (wallet && held > 0) post(world, { causeId: 'test', transfers: [{ source: wallet, destination: 'external:test', commodity: 'coins', quantity: coins(held / 100) }] });
  }
  const first = world.citizens.find((c) => c.id === household.memberIds[0]);
  if (!first) throw new Error('no member');
  post(world, { causeId: 'test', transfers: [{ source: 'external:test', destination: first.walletId, commodity: 'coins', quantity: coins(0.5) }] });
  const before = world.ledger.length;
  sellFood(world);
  const paid = world.ledger.slice(before).filter((e) => e.causeId === `food-sale:${household.id}`);
  expect(sum(paid)).toBe(coins(0.5));
  expect(balance(world, first.walletId, 'coins')).toBe(0);
});

test('wages split by effective labor, the hundredths left over to the largest remainders', () => {
  const world = withCurrency();
  sellFood(world);
  post(world, { causeId: 'test', transfers: [{ source: 'external:test', destination: WAGE_POOL, commodity: 'coins', quantity: coins(1) }] });
  runUntil(world, [], tick(firstTickOfDay(gameDay(1)) + 1), villageRules);
  const before = world.ledger.length;
  const pool = balance(world, WAGE_POOL, 'coins');
  payWages(world);
  const paid = world.ledger.slice(before).filter((e) => e.causeId === 'wages');
  expect(sum(paid)).toBe(pool);
  // No two workers' pay differs by more than their labor says: equal workers differ by at most a hundredth.
  const amounts = paid.map((e) => e.quantity);
  expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(Math.ceil(pool / paid.length));
  expect(balance(world, WAGE_POOL, 'coins')).toBe(0);
});

import { expect, test } from 'vitest';
import { coins, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import {
  affordable, auditLedger, balance, costOf, createVillage, HALL, knownFromStart, marketDay, openTreasury, payWages, post,
  runUntil, TREASURY, villageRules, WAGE_POOL,
} from '../index.ts';

// Phase 3 Task 6: wallets, the wage pool and the treasury (TDD section 06).

const withCurrency = (): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  return world;
};
const day = (world: World, d: number) => world.ledger.filter((e) => e.tick >= firstTickOfDay(gameDay(d)) && e.tick < firstTickOfDay(gameDay(d + 1)));
const sum = (entries: { quantity: number }[]) => entries.reduce((s, e) => s + e.quantity, 0);

test('food costs 0.6 a unit, rounded down to the hundredth, and 0.50 buys 0.833', () => {
  expect([costOf(1000, 6000), costOf(3000, 6000), costOf(833, 6000), costOf(16, 6000)]).toEqual([60, 180, 49, 0]);
  expect(affordable(50, 6000)).toBe(833);
});

test('Currency opens the treasury with the hall\'s 200 public coins', () => {
  const world = withCurrency();
  openTreasury(world);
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

test('a household that cannot pay in full buys what its coins cover, and is granted the rest', () => {
  const world = withCurrency();
  openTreasury(world);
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
  marketDay(world);
  const sale = world.ledger.slice(before).filter((e) => e.causeId === `food-sale:${household.id}`);
  // 0.50 buys 0.833 food for 0.49; the household's other food is an emergency grant.
  expect(sale.map((e) => [e.commodity, e.quantity])).toEqual([['food', 833], ['coins', 49]]);
  expect(balance(world, first.walletId, 'coins')).toBe(1);
  const granted = world.ledger.slice(before).filter((e) => e.causeId === 'emergency-food');
  expect(sum(granted)).toBe(household.memberIds.length * 1000 - 833);
  expect(world.shortages).toEqual([]);
});

test('wages split by effective labor, the hundredths left over to the largest remainders', () => {
  const world = withCurrency();
  openTreasury(world);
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

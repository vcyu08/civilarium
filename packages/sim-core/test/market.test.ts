import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import type { Command, World } from '@civilarium/contracts';
import {
  applyCommand, balance, costOf, createVillage, HALL, knownFromStart, marketDay, nextPrice, reserveOf, runUntil, villageRules, walletsOf,
} from '../index.ts';

// Phase 3 Task 7: the staple market and the reserve (TDD M03; GDD section 05).

const withCurrency = (): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  return world;
};
const send = (world: World, content: Record<string, unknown>) =>
  applyCommand(world, { ...content, seq: world.lastSequence + 1, tick: world.tick } as Command, villageRules);
const setFood = (world: World, food: number) => { world.accounts[HALL] = { ...world.accounts[HALL], food: units(food) } as never; };

test('M03: the price holds when demand meets supply, moves toward the shortage, and stays within 0.06 and 6', () => {
  expect(nextPrice(6000, 20_000, 20_000)).toBe(6000);
  expect(nextPrice(6000, 0, 0)).toBe(6000);
  // D twice S: 0.6 × exp(0.12 × 1/3) = 0.62449.
  expect(nextPrice(6000, 20_000, 10_000)).toBe(6245);
  expect(nextPrice(6000, 10_000, 20_000)).toBe(5765);
  expect(nextPrice(60_000, 1, 0)).toBe(60_000);
  expect(nextPrice(600, 0, 1)).toBe(600);
});

test('the food price stays at 0.6 while every household can afford its need, and falls once one cannot', () => {
  const world = withCurrency();
  const allAfford = () => world.households.every((h) => {
    const wallets = walletsOf(world, h.memberIds);
    return costOf(wallets.length * 1000, world.foodPrice) <= wallets.reduce((s, w) => s + balance(world, w, 'coins'), 0);
  });
  let day = 1;
  for (; allAfford(); day += 1) {
    runUntil(world, [], firstTickOfDay(gameDay(day + 1)), villageRules);
    expect(world.foodPrice).toBe(6000);
  }
  // A household with no wage spends its 10 coins within days; then demand falls short of supply.
  expect(day).toBeGreaterThan(2);
  runUntil(world, [], firstTickOfDay(gameDay(day + 1)), villageRules);
  expect(world.foodPrice).toBeLessThan(6000);
});

test('the reserve holds 15 days of food back from sale, but everyone still eats', () => {
  const world = withCurrency();
  // 20 residents: the reserve is 300. With 310 in store, only 10 is for sale and the rest of the need is granted.
  expect(reserveOf(world)).toBe(units(300));
  setFood(world, 310);
  const day = marketDay(world);
  expect([day.supply, day.demand]).toEqual([units(10), units(20)]);
  const sold = world.ledger.filter((e) => e.causeId.startsWith('food-sale:') && e.commodity === 'food').reduce((s, e) => s + e.quantity, 0);
  const granted = world.ledger.filter((e) => e.causeId === 'emergency-food').reduce((s, e) => s + e.quantity, 0);
  expect([sold, granted]).toEqual([units(10), units(10)]);
  expect(balance(world, HALL, 'food')).toBe(units(290));
  expect(world.shortages).toEqual([]);
  // Demand above supply raises the price for tomorrow.
  expect(world.foodPrice).toBeGreaterThan(6000);
});

test('a reserve of 0 sells everything; 30 days sells nothing from a store of 600', () => {
  const none = withCurrency();
  none.policy = { ...none.policy, foodReserveDays: 0 };
  setFood(none, 30);
  expect(marketDay(none).supply).toBe(units(20));
  const full = withCurrency();
  full.policy = { ...full.policy, foodReserveDays: 30 };
  setFood(full, 600);
  expect(marketDay(full).supply).toBe(0);
});

test('a ration of 80% feeds 16 of 20 and records 4 unmet, from the next dawn', () => {
  const world = withCurrency();
  expect(send(world, { type: 'SetPolicy', policy: 'ration', value: 80 })).toEqual({ ok: true });
  expect(world.policy.rationPercent).toBe(100);
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  expect(world.policy.rationPercent).toBe(80);
  const eaten = world.ledger.filter((e) => e.commodity === 'food' && e.destination === 'external:consumed').reduce((s, e) => s + e.quantity, 0);
  expect(eaten).toBe(units(16));
  expect(world.shortages.map((s) => [s.commodity, s.quantity])).toEqual([['food', units(4)]]);
});

test('before Currency the ration applies to shared stores too', () => {
  const world = createVillage('aurel');
  world.policy = { ...world.policy, rationPercent: 80 };
  runUntil(world, [], firstTickOfDay(gameDay(1)) + 3 as never, villageRules);
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  expect(world.shortages.filter((s) => s.commodity === 'food').map((s) => s.quantity)).toEqual([units(4)]);
});

test('policy commands take only the GDD\'s choices', () => {
  const world = withCurrency();
  expect(send(world, { type: 'SetPolicy', policy: 'foodReserve', value: 20 })).toEqual({ ok: false, reason: 'bad-policy-value' });
  expect(send(world, { type: 'SetPolicy', policy: 'tax', value: 0 })).toEqual({ ok: false, reason: 'unknown-policy' });
  expect(send(world, { type: 'SetPolicy', policy: 'foodReserve', value: 30 })).toEqual({ ok: true });
  expect(world.pendingPolicy).toEqual({ foodReserveDays: 30 });
});

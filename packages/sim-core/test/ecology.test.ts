import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import {
  auditLedger, balance, createVillage, happinessView, openStocks, projectStock, stockHistory, recoveryThreshold, regrowth, runUntil, shareStock, stockAccount, villageRules,
} from '../index.ts';

// Phase 5 Task 1: M10's renewable stocks (TDD section 08). R′ = clamp(R + aR(1 − R/B) − harvest, 0, B).

test('regrowth is aR(1 − R/B) in whole milliunits, rounded down', () => {
  expect(regrowth(units(500), units(1000), 80)).toBe(units(20));
  // The peaks M10 gives: aB/4, 20 fish and 5 wood a day.
  expect(regrowth(units(500), units(1000), 80)).toBe((80 * units(1000)) / 4000);
  expect(regrowth(units(250), units(500), 40)).toBe(units(5));
  // 0.08 × 800 × 0.2 = 12.8, and 0.04 × 400 × 0.2 = 3.2.
  expect(regrowth(units(800), units(1000), 80)).toBe(units(12) + 800);
  expect(regrowth(units(400), units(500), 40)).toBe(units(3) + 200);
  // B = 0 gives zero; so does an empty stock, and a full one.
  expect(regrowth(units(10), 0, 80)).toBe(0);
  expect(regrowth(0, units(1000), 80)).toBe(0);
  expect(regrowth(units(1000), units(1000), 80)).toBe(0);
  // A fraction of a milliunit is dropped.
  expect(regrowth(1, units(1000), 80)).toBe(0);
});

test('a fresh island opens fish at 800 and forest at 400, and the first day regrows them from that opening', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(2)), villageRules);
  expect(balance(world, stockAccount('fish'), 'food')).toBe(units(812) + 800);
  // Aurel's lumber camp is not worked on day 1, so the forest only grows.
  const felled = world.ledger.filter((e) => e.source === stockAccount('forest')).reduce((s, e) => s + e.quantity, 0);
  expect(balance(world, stockAccount('forest'), 'wood')).toBe(units(403) + 200 - felled);
  const opened = world.ledger.filter((e) => e.source === 'external:habitat');
  expect(opened.map((e) => [e.destination, e.quantity])).toEqual([[stockAccount('fish'), units(800)], [stockAccount('forest'), units(400)]]);
  expect(world.ledger.some((e) => e.source === 'external:regrowth' && e.destination === stockAccount('fish'))).toBe(true);
  expect(auditLedger(world)).toEqual([]);
});

// Phase 5 Task 2, decision 2: a short stock is shared in proportion to each request, leftover milliunits by largest
// remainder and then by ID.
test('enough stock gives every request in full; a short stock is shared by request', () => {
  expect(shareStock(units(100), [{ id: 2, quantity: units(15) }, { id: 1, quantity: units(15) }])).toEqual(new Map([[1, units(15)], [2, units(15)]]));
  expect(shareStock(units(10), [{ id: 7, quantity: units(15) }])).toEqual(new Map([[7, units(10)]]));
  expect(shareStock(units(20), [{ id: 1, quantity: units(15) }, { id: 2, quantity: units(15) }])).toEqual(new Map([[1, units(10)], [2, units(10)]]));
  // 10 × 15/33 = 4.5454… and 10 × 18/33 = 5.4545…: 4.545 and 5.454, and the last milliunit to the larger remainder.
  expect(shareStock(units(10), [{ id: 1, quantity: units(15) }, { id: 2, quantity: units(18) }])).toEqual(new Map([[1, 4545], [2, 5455]]));
  // Equal remainders: the lower ID first. 1 ÷ 3 each, then the one left over.
  expect(shareStock(1, [{ id: 5, quantity: 1 }, { id: 3, quantity: 1 }, { id: 4, quantity: 1 }])).toEqual(new Map([[3, 1], [4, 0], [5, 0]]));
  expect(shareStock(0, [{ id: 1, quantity: units(15) }])).toEqual(new Map([[1, 0]]));
});

// Phase 5 Task 4, decision 4: the recovery threshold is the lowest stock whose regrowth still meets the catch.
test('below about 341.9 fish, regrowth cannot meet a Nets dock\'s 18 a day; nothing sustains two docks\' 30', () => {
  const world = createVillage('aurel');
  const at18 = recoveryThreshold(world, 'fish', units(18));
  if (at18 === null) throw new Error('18 a day is below the peak of 20');
  expect(regrowth(at18, units(1000), 80)).toBeGreaterThanOrEqual(units(18));
  expect(regrowth(at18 - 1, units(1000), 80)).toBeLessThan(units(18));
  // The exact lower root, 500 × (1 − √0.1) = 341.886…, rounded up to a whole milliunit that meets it.
  expect(Math.abs(at18 - 341_886)).toBeLessThan(5);
  expect(recoveryThreshold(world, 'fish', units(30))).toBeNull();
  expect(recoveryThreshold(world, 'fish', units(20))).toBe(units(500));
  expect(recoveryThreshold(world, 'fish', 0)).toBe(0);
});

test('the projection steps the stock as the day close does: catch first, then regrowth on the opening stock', () => {
  const world = createVillage('aurel');
  openStocks(world, { fish: units(500) });
  // A09 by projection: 500 + 20 − 30.
  expect(projectStock(world, 'fish', units(30), 1)).toEqual([units(490)]);
  // From 800 with 30 asked: 800 − 30 + 12.8.
  expect(projectStock(createVillage('aurel'), 'fish', units(30), 2)[0]).toBe(units(782) + 800);
});

// Phase 5 Task 5: the ecology panel reads the stocks' history from the ledger, and happiness (decision 7).
test('the stock history is the ledger replayed: each day\'s change is that day\'s regrowth less its catch', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(41)), villageRules);
  for (const stock of ['fish', 'forest'] as const) {
    const history = stockHistory(world, stock, 30);
    expect(history.map((h) => h.day)).toEqual(Array.from({ length: 30 }, (_, i) => 11 + i));
    expect(history.at(-1)?.level).toBe(balance(world, stockAccount(stock), stock === 'fish' ? 'food' : 'wood'));
    for (let i = 1; i < history.length; i += 1) {
      const day = history[i]?.day ?? 0;
      const moved = world.ledger.filter((e) => Math.floor(e.tick / 4) + 1 === day)
        .reduce((s, e) => s + (e.destination === stockAccount(stock) ? e.quantity : 0) - (e.source === stockAccount(stock) ? e.quantity : 0), 0);
      expect((history[i]?.level ?? 0) - (history[i - 1]?.level ?? 0)).toBe(moved);
    }
  }
  // Before the island's first day there is only the opening level.
  expect(stockHistory(createVillage('aurel'), 'fish', 3)).toEqual([]);
});

test('happiness is the mean share of food, water, bed and work-or-study needs met', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(31)), villageRules);
  const h = happinessView(world);
  expect(h.value).toBe(Math.floor((h.food + h.water + h.beds + h.occupied) / 4));
  for (const share of [h.food, h.water, h.beds, h.occupied]) {
    expect(share).toBeGreaterThanOrEqual(0);
    expect(share).toBeLessThanOrEqual(1000);
  }
  // Everyone on Aurel has a bed at the start.
  expect(h.beds).toBe(1000);
});

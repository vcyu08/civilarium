import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { auditLedger, balance, createVillage, regrowth, runUntil, stockAccount, villageRules } from '../index.ts';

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

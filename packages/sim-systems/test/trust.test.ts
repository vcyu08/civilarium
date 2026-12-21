import { DAYS_PER_MONTH, firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { departureMonths } from '../migration.ts';
import { citizenRules } from '../rules.ts';
import { nextTrust, trustTarget, trustWarning } from '../trust.ts';

// Phase 4 Task 6, decision 5 (TDD section 06): monthly trust moves 10% toward 0.5 × staple coverage + 0.3 × service
// access + 0.2 × paid wage share, unavailable terms left out and the rest reweighted. Warn after three months below 0.35.

test('the target weighs the three terms 0.5, 0.3 and 0.2, and reweights what is left when a term is unavailable', () => {
  expect(trustTarget({ coverage: 1000, service: 500, wages: 800 })).toBe(810);
  // Before Currency there are no wages: (0.5 × 800 + 0.3 × 400) / 0.8 = 650.
  expect(trustTarget({ coverage: 800, service: 400, wages: null })).toBe(650);
  // With neither a service nor wages, coverage alone.
  expect(trustTarget({ coverage: 730, service: null, wages: null })).toBe(730);
});

test('each month trust moves a tenth of the way, rounded to the nearest thousandth', () => {
  expect(nextTrust(500, 810)).toBe(531);
  expect(nextTrust(500, 0)).toBe(450);
  expect(nextTrust(344, 1000)).toBe(410);
  expect(nextTrust(271, 1000)).toBe(344);
});

const closeMonth = (world: ReturnType<typeof createVillage>, months: number) =>
  runUntil(world, [], firstTickOfDay(gameDay(months * DAYS_PER_MONTH + 1)), citizenRules);

test('Aurel\'s first month: every need met, no services and no Currency, so trust rises from 0.5 to 0.55', () => {
  const world = createVillage('aurel');
  expect(world.trust).toBe(500);
  closeMonth(world, 1);
  expect(world.trust).toBe(550);
});

test('three months below 0.35 raise the warning, and a month above clears it', () => {
  const world = createVillage('aurel');
  world.trust = 100;
  closeMonth(world, 2);
  expect([world.trust, world.lowTrustMonths, trustWarning(world)]).toEqual([271, 2, false]);
  closeMonth(world, 3);
  expect([world.trust, world.lowTrustMonths, trustWarning(world)]).toEqual([344, 3, true]);
  // Low trust counts toward leaving as a short month would.
  expect(departureMonths(world)).toBeGreaterThanOrEqual(3);
  closeMonth(world, 4);
  expect([world.trust, world.lowTrustMonths, trustWarning(world)]).toEqual([410, 0, false]);
});

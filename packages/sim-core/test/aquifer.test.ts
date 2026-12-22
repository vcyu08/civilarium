import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import * as content from '@civilarium/content';
import * as rival from '@civilarium/content/rival';
import {
  auditLedger, balance, createVillage, currentRulesFor, describeRules, openStocks, regrowth, rivalRulesHash, rulesHash, runUntil, shareStock, stateHash, stockAccount, stockFloor, villageRules,
} from '../index.ts';

// Phase 8 Task 1 (decisions 1 and 2): a rival game shares one aquifer, an M10 stock beside fish and forest. In a rival
// game wells draw from it, as does the village upriver; a short aquifer is shared in proportion to each request.

const DAY2 = firstTickOfDay(gameDay(2));
const drawsFrom = (world: ReturnType<typeof createVillage>) => world.ledger.filter((e) => e.source === stockAccount('aquifer'));

test('an island game has no aquifer and no rival, so its state is as it was', () => {
  const world = createVillage('aurel');
  runUntil(world, [], DAY2, villageRules);
  expect('rival' in world).toBe(false);
  expect(world.accounts[stockAccount('aquifer')]).toBeUndefined();
  // Wells still draw from outside, as in every phase before.
  expect(world.ledger.some((e) => e.source === 'external:well')).toBe(true);
  const plain = createVillage('aurel');
  const rival = createVillage('aurel', { rival: true });
  expect(stateHash(plain)).not.toBe(stateHash(rival));
  expect(stateHash(createVillage('aurel', { rival: false }))).toBe(stateHash(plain));
});

test('a rival game opens the aquifer at 6,000 of 8,000 and regrows it by a = 0.05 from the day\'s opening', () => {
  const world = createVillage('aurel', { rival: true });
  expect(world.rival).toMatchObject({ waterRequest: units(20) });
  runUntil(world, [], DAY2, villageRules);
  const opened = world.ledger.filter((e) => e.source === 'external:habitat' && e.destination === stockAccount('aquifer'));
  expect(opened.map((e) => e.quantity)).toEqual([units(6000)]);
  // 0.05 × 6,000 × (1 − 6,000/8,000) = 75.
  expect(regrowth(units(6000), units(8000), 50)).toBe(units(75));
  const drawn = drawsFrom(world).reduce((s, e) => s + e.quantity, 0);
  expect(balance(world, stockAccount('aquifer'), 'water')).toBe(units(6000) + units(75) - drawn);
  expect(auditLedger(world)).toEqual([]);
});

test('in a rival game the well and the village upriver both draw from the aquifer, each draw in the ledger', () => {
  const world = createVillage('aurel', { rival: true });
  runUntil(world, [], DAY2, villageRules);
  const well = world.buildings.find((b) => b.type === 'well');
  if (!well) throw new Error('Aurel starts with a well');
  expect(world.ledger.some((e) => e.source === 'external:well')).toBe(false);
  const draws = drawsFrom(world);
  expect(draws.filter((e) => e.causeId === `building:${well.id}`).length).toBe(1);
  expect(draws.filter((e) => e.causeId === 'rival:water').map((e) => [e.destination, e.commodity, e.quantity])).toEqual([['external:rival', 'water', units(20)]]);
});

test('a short aquifer is shared between the well and the village upriver in proportion to what each asks', () => {
  const world = createVillage('aurel', { rival: true });
  // 10 above the floor of 2,000 (see the floor test below): what is left to share.
  openStocks(world, { aquifer: units(2010) });
  runUntil(world, [], DAY2, villageRules);
  const well = world.buildings.find((b) => b.type === 'well');
  if (!well) throw new Error('Aurel starts with a well');
  const draws = drawsFrom(world);
  const wellGot = draws.filter((e) => e.causeId === `building:${well.id}`).reduce((s, e) => s + e.quantity, 0);
  const rivalGot = draws.filter((e) => e.causeId === 'rival:water').reduce((s, e) => s + e.quantity, 0);
  const shortfall = world.harvestShortfalls.find((s) => s.buildingId === well.id && s.stock === 'aquifer');
  if (!shortfall) throw new Error('the well asked for more than it got');
  // The well's request is what it got plus what it went short; the rival asked for 20. All 10 are taken, by share.
  const asked = wellGot + shortfall.quantity;
  expect(wellGot + rivalGot).toBe(units(10));
  expect(new Map([[0, rivalGot], [well.id, wellGot]])).toEqual(shareStock(units(10), [{ id: 0, quantity: units(20) }, { id: well.id, quantity: asked }]));
  expect(auditLedger(world)).toEqual([]);
});

// The designer's decision after the Phase 9 rival sweep: the aquifer, like the forest, keeps a protected floor, 25% of
// its capacity, which no well and no village draws below. 0.25 × 8,000 = 2,000.
test('no draw takes the aquifer below its floor of 2,000, a quarter of its capacity', () => {
  const world = createVillage('aurel', { rival: true });
  expect(stockFloor(world, 'aquifer')).toBe(units(2000));
  expect(stockFloor(createVillage('aurel'), 'aquifer')).toBe(units(2000));
  openStocks(world, { aquifer: units(2000) });
  runUntil(world, [], DAY2, villageRules);
  // At the floor nothing is drawn: the well goes short and the village upriver gets nothing; regrowth still comes.
  // 0.05 × 2,000 × (1 − 2,000/8,000) = 75.
  expect(drawsFrom(world)).toEqual([]);
  const well = world.buildings.find((b) => b.type === 'well');
  expect(world.harvestShortfalls.some((s) => s.buildingId === well?.id && s.stock === 'aquifer')).toBe(true);
  expect(balance(world, stockAccount('aquifer'), 'water')).toBe(units(2075));
  expect(auditLedger(world)).toEqual([]);
});

test('the aquifer\'s floor is a rival table, a quarter of its capacity', () => {
  expect(rival.AQUIFER_FLOOR).toBe(250);
});

test('a rival game runs on its own rules hash, which covers the rival tables; the island\'s leaves them out', () => {
  expect(createVillage('aurel').rulesHash).toBe(rulesHash);
  expect(createVillage('aurel', { rival: true }).rulesHash).toBe(rivalRulesHash);
  expect(rivalRulesHash).not.toBe(rulesHash);
  expect(currentRulesFor(createVillage('aurel', { rival: true }))).toBe(rivalRulesHash);
  expect(currentRulesFor(createVillage('aurel'))).toBe(rulesHash);
  // The rival tables are what tells the two apart: they are not in the island's content.
  expect(Object.keys(content).filter((k) => k in rival)).toEqual([]);
  expect(describeRules(rival.AQUIFER)).toEqual({ commodity: 'water', opening: '6000000', capacity: '8000000', regrowth: '50' });
});

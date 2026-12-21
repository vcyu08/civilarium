import { expect, test } from 'vitest';
import { coins, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Command, World } from '@civilarium/contracts';
import {
  applyCommand, auditLedger, balance, budgetView, committedCoins, createVillage, knownFromStart, openTreasury, payGrants, payWages,
  post, students, TREASURY, villageRules, WAGE_POOL,
} from '../index.ts';

// Phase 4 Task 4: income tax (decision 2) and the treasury's liabilities (decision 1; TDD section 06).

const withCurrency = (known: readonly string[] = []): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency', ...known] as never);
  openTreasury(world);
  return world;
};
const send = (world: World, content: Record<string, unknown>) =>
  applyCommand(world, { ...content, seq: world.lastSequence + 1, tick: world.tick } as Command, villageRules);
const enrol = (world: World, count: number) => {
  const ids = world.citizens.slice(0, count).map((c) => c.id);
  world.citizens = world.citizens.map((c) => (ids.includes(c.id) ? { ...c, workplaceId: null, study: { schoolId: 1 as never, trade: 'farming', days: 0 } } : c));
  return ids;
};

test('the TDD\'s payroll: 10 coins at 20% leaves the worker 8 and gives the treasury 2, in one transaction', () => {
  const world = withCurrency(['ledgers']);
  world.policy = { ...world.policy, incomeTaxPercent: 20 };
  world.tick = tick(firstTickOfDay(gameDay(1)) + 3);
  // One worker, the first farmer, is the only one at work today; the pool holds 10 coins.
  const farm = world.buildings.find((b) => b.type === 'farm');
  const worker = farm?.assignedIds[0];
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.id === farm?.id ? [worker as never] : [] }));
  post(world, { causeId: 'test', transfers: [{ source: 'external:test', destination: WAGE_POOL, commodity: 'coins', quantity: coins(10) }] });
  const wallet = world.citizens.find((c) => c.id === worker)?.walletId ?? 'store:none';
  const [w0, t0] = [balance(world, wallet, 'coins'), balance(world, TREASURY, 'coins')];
  payWages(world);
  expect([balance(world, wallet, 'coins') - w0, balance(world, TREASURY, 'coins') - t0]).toEqual([coins(8), coins(2)]);
  const entries = world.ledger.filter((e) => e.causeId === 'wages');
  expect(new Set(entries.map((e) => e.transactionId)).size).toBe(1);
  expect(entries.filter((e) => e.source === WAGE_POOL).reduce((s, e) => s + e.quantity, 0)).toBe(coins(10));
  expect(auditLedger(world)).toEqual([]);
});

test('tax rounds down for the treasury, and the 20% band waits for Ledgers', () => {
  expect(send(withCurrency(), { type: 'SetPolicy', policy: 'incomeTax', value: 20 })).toEqual({ ok: false, reason: 'needs-technology' });
  expect(send(withCurrency(), { type: 'SetPolicy', policy: 'incomeTax', value: 10 })).toEqual({ ok: true });
  expect(send(withCurrency(['ledgers']), { type: 'SetPolicy', policy: 'incomeTax', value: 20 })).toEqual({ ok: true });
  expect(send(createVillage('aurel'), { type: 'SetPolicy', policy: 'incomeTax', value: 10 })).toEqual({ ok: false, reason: 'needs-technology' });
});

test('a grant that would promise more than the treasury holds is refused; one within it is a commitment', () => {
  const world = withCurrency();
  enrol(world, 4);
  // Four grants of 5 promise 20 coins; the treasury holds 200.
  expect(send(world, { type: 'SetPolicy', policy: 'tuitionGrant', value: 5 })).toEqual({ ok: true });
  expect(committedCoins(world)).toBe(coins(20));
  expect(budgetView(world).uncommitted).toBe(balance(world, TREASURY, 'coins') - coins(20));
  const poor = withCurrency();
  enrol(poor, 4);
  post(poor, { causeId: 'test', transfers: [{ source: TREASURY, destination: 'external:test', commodity: 'coins', quantity: coins(185) }] });
  expect(send(poor, { type: 'SetPolicy', policy: 'tuitionGrant', value: 5 })).toEqual({ ok: false, reason: 'over-commitment' });
});

test('with only 15 coins left when grants fall due, three are paid in ID order and the fourth is cut, never below zero', () => {
  const world = withCurrency();
  const four = enrol(world, 4);
  world.policy = { ...world.policy, tuitionGrant: 5 };
  post(world, { causeId: 'test', transfers: [{ source: TREASURY, destination: 'external:test', commodity: 'coins', quantity: coins(185) }] });
  expect(students(world).map((c) => c.id)).toEqual(four);
  const cut = payGrants(world);
  expect(cut).toEqual([four[3]]);
  expect(balance(world, TREASURY, 'coins')).toBe(0);
  expect(world.ledger.filter((e) => e.causeId === 'tuition-grant').length).toBe(3);
});

test('a grant asked for on the day Currency arrives, before the treasury opens, is judged against the hall\'s coins', () => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  enrol(world, 4);
  expect(world.accounts[TREASURY]).toBeUndefined();
  expect(send(world, { type: 'SetPolicy', policy: 'tuitionGrant', value: 5 })).toEqual({ ok: true });
  expect(budgetView(world).uncommitted).toBe(coins(200) - coins(20));
});

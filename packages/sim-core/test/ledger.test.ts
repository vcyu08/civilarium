import { expect, test } from 'vitest';
import { coins, milliunits, units } from '@civilarium/contracts';
import type { Transfer } from '@civilarium/contracts';
import { auditLedger, balance, openStore, post } from '../ledger.ts';
import { stateHash } from '../hash.ts';
import { createWorld } from '../world.ts';

const hall = 'store:hall';
const granary = 'store:granary';
const wood = (source: Transfer['source'], destination: Transfer['destination'], n: number): Transfer =>
  ({ source, destination, commodity: 'wood', quantity: units(n) });

function stocked() {
  const world = createWorld('aurel');
  openStore(world, hall);
  openStore(world, granary);
  post(world, { causeId: 'start', transfers: [wood('external:founding', hall, 80)] });
  return world;
}

test('a transaction moves goods and records who, what and why', () => {
  const world = stocked();
  const nextId = world.nextId;
  const result = post(world, { causeId: 'haul', transfers: [wood(hall, granary, 30)] });
  expect(result.ok).toBe(true);
  expect([balance(world, hall, 'wood'), balance(world, granary, 'wood')]).toEqual([50_000, 30_000]);
  // Phase 5 Task 1: the second transaction is number 2, counted from the ledger, and no entity ID is spent on it.
  expect(world.ledger.at(-1)).toEqual({
    tick: 0, transactionId: 2, source: hall, destination: granary, commodity: 'wood', quantity: 30_000, causeId: 'haul',
  });
  expect(world.nextId).toBe(nextId);
  post(world, { causeId: 'haul', transfers: [wood(granary, hall, 10), wood(hall, granary, 1)] });
  expect(world.ledger.map((e) => e.transactionId)).toEqual([1, 2, 3, 3]);
});

test('a transaction that would overdraw any account is rejected whole', () => {
  const world = stocked();
  const before = stateHash(world);
  const result = post(world, {
    causeId: 'build',
    transfers: [wood(hall, 'external:used', 10), { source: hall, destination: 'external:used', commodity: 'stone', quantity: units(1) }],
  });
  expect(result).toEqual({ ok: false, account: hall, commodity: 'stone', short: 1000 });
  expect(stateHash(world)).toBe(before);
});

test('an account may be emptied exactly, and not one thousandth further', () => {
  const world = stocked();
  expect(post(world, { causeId: 'x', transfers: [{ source: hall, destination: 'external:used', commodity: 'wood', quantity: milliunits(80_001) }] }).ok).toBe(false);
  expect(post(world, { causeId: 'x', transfers: [wood(hall, 'external:used', 80)] }).ok).toBe(true);
  expect(balance(world, hall, 'wood')).toBe(0);
});

test('two transfers that each fit but together overdraw are rejected', () => {
  const world = stocked();
  expect(post(world, { causeId: 'x', transfers: [wood(hall, granary, 50), wood(hall, 'external:used', 50)] }).ok).toBe(false);
  expect(balance(world, hall, 'wood')).toBe(80_000);
});

test('malformed transactions are bugs, so they throw and change nothing', () => {
  const world = stocked();
  const before = stateHash(world);
  const bad: Transfer[][] = [
    [],
    [{ source: hall, destination: granary, commodity: 'wood', quantity: milliunits(0) }],
    [{ source: hall, destination: granary, commodity: 'wood', quantity: milliunits(-5) }],
    [wood(hall, hall, 1)],
    [wood('external:a', 'external:b', 1)],
    [wood(hall, granary, 1), wood(hall, 'store:unopened', 1)],
  ];
  for (const transfers of bad) expect(() => post(world, { causeId: 'x', transfers })).toThrow();
  expect(() => post(world, { causeId: '', transfers: [wood(hall, granary, 1)] })).toThrow();
  expect(stateHash(world)).toBe(before);
});

test('the audit rebuilds every balance from the ledger and catches an unexplained change', () => {
  const world = stocked();
  post(world, { causeId: 'tax', transfers: [{ source: 'external:founding', destination: hall, commodity: 'coins', quantity: coins(200) }] });
  post(world, { causeId: 'haul', transfers: [wood(hall, granary, 30)] });
  expect(auditLedger(world)).toEqual([]);
  const account = world.accounts[hall];
  if (!account) throw new Error('missing hall');
  account.wood = units(51);
  expect(auditLedger(world)).toEqual(['store:hall wood: balance 51000, ledger 50000']);
});

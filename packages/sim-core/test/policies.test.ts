import { expect, test } from 'vitest';
import { allocateId, coins, units } from '@civilarium/contracts';
import type { BuildingId, Command, World } from '@civilarium/contracts';
import {
  applyCommand, balance, createVillage, knownFromStart, openTreasury, payGrants, post, students, TREASURY, villageRules, walletsOf,
} from '../index.ts';

// Phase 4 Task 3: immigration, tuition grants and the market fee (GDD section 04), each from the next dawn.

const withCurrency = (): World => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  openTreasury(world);
  return world;
};
const send = (world: World, content: Record<string, unknown>) =>
  applyCommand(world, { ...content, seq: world.lastSequence + 1, tick: world.tick } as Command, villageRules);

test('the three controls take their GDD choices, wait for the next dawn, and grants and fees wait for Currency', () => {
  const before = createVillage('aurel');
  expect(send(before, { type: 'SetPolicy', policy: 'immigration', value: 0 })).toEqual({ ok: true });
  expect(send(before, { type: 'SetPolicy', policy: 'tuitionGrant', value: 5 })).toEqual({ ok: false, reason: 'needs-technology' });
  expect(send(before, { type: 'SetPolicy', policy: 'marketFee', value: 0 })).toEqual({ ok: false, reason: 'needs-technology' });
  const world = withCurrency();
  expect(world.policy).toMatchObject({ immigration: 1, tuitionGrant: 0, marketFeePercent: 5 });
  expect(send(world, { type: 'SetPolicy', policy: 'tuitionGrant', value: 5 })).toEqual({ ok: true });
  expect(send(world, { type: 'SetPolicy', policy: 'marketFee', value: 0 })).toEqual({ ok: true });
  expect(send(world, { type: 'SetPolicy', policy: 'marketFee', value: 10 })).toEqual({ ok: false, reason: 'bad-policy-value' });
  expect(send(world, { type: 'SetPolicy', policy: 'immigration', value: 2 })).toEqual({ ok: false, reason: 'bad-policy-value' });
  expect(world.policy.tuitionGrant).toBe(0);
  expect(world.pendingPolicy).toEqual({ tuitionGrant: 5, marketFeePercent: 0 });
});

test('four students and a grant of 5: the treasury pays 20, five to each, at the month close', () => {
  const world = withCurrency();
  const four = world.citizens.slice(0, 4).map((c) => c.id);
  world.citizens = world.citizens.map((c) => (four.includes(c.id) ? { ...c, workplaceId: null, study: { schoolId: 1 as never, trade: 'farming', days: 0 } } : c));
  world.policy = { ...world.policy, tuitionGrant: 5 };
  expect(students(world).map((c) => c.id)).toEqual(four);
  const before = balance(world, TREASURY, 'coins');
  const wallets = four.map((id) => balance(world, world.citizens.find((c) => c.id === id)?.walletId ?? 'store:none', 'coins'));
  payGrants(world);
  expect(before - balance(world, TREASURY, 'coins')).toBe(coins(20));
  expect(four.map((id, i) => balance(world, world.citizens.find((c) => c.id === id)?.walletId ?? 'store:none', 'coins') - (wallets[i] ?? 0)))
    .toEqual([coins(5), coins(5), coins(5), coins(5)]);
  expect(world.ledger.filter((e) => e.causeId === 'tuition-grant').length).toBe(4);
});

test('at a fee of 0 a 20-coin sale pays the seller all 20', () => {
  const world = withCurrency();
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'market', tileId: 37 as never, assignedIds: [], remainder: 0 });
  world.policy = { ...world.policy, marketFeePercent: 0 };
  const [seller, buyer] = world.households;
  if (!seller || !buyer) throw new Error('two households needed');
  const buyerWallet = walletsOf(world, buyer.memberIds)[0] ?? 'store:none';
  post(world, { causeId: 'setup', transfers: [
    { source: 'external:test', destination: seller.inventoryId, commodity: 'food', quantity: units(10) },
    { source: 'external:test', destination: buyerWallet, commodity: 'coins', quantity: coins(20) },
  ] });
  const funds = (ids: readonly number[]) => walletsOf(world, ids as never).reduce((s, w) => s + balance(world, w, 'coins'), 0);
  const [s0, t0] = [funds(seller.memberIds), balance(world, TREASURY, 'coins')];
  expect(send(world, { type: 'SellGoods', sellerId: seller.id, buyerId: buyer.id, commodity: 'food', quantity: units(10), price: coins(20) })).toEqual({ ok: true });
  expect([funds(seller.memberIds) - s0, balance(world, TREASURY, 'coins') - t0]).toEqual([coins(20), 0]);
});

test('Phase 4 Task 5: the forest floor takes 0, 20 or 40% from the start; permits wait for Forestry', () => {
  const world = createVillage('aurel');
  expect(world.policy).toMatchObject({ forestFloorPercent: 20, extractionPermits: 2 });
  expect(send(world, { type: 'SetPolicy', policy: 'forestFloor', value: 40 })).toEqual({ ok: true });
  expect(send(world, { type: 'SetPolicy', policy: 'forestFloor', value: 30 })).toEqual({ ok: false, reason: 'bad-policy-value' });
  expect(send(world, { type: 'SetPolicy', policy: 'extractionPermits', value: 1 })).toEqual({ ok: false, reason: 'needs-technology' });
  const forestry = createVillage('aurel');
  knownFromStart(forestry, ['forestry']);
  expect(send(forestry, { type: 'SetPolicy', policy: 'extractionPermits', value: 1 })).toEqual({ ok: true });
  expect(send(forestry, { type: 'SetPolicy', policy: 'extractionPermits', value: 3 })).toEqual({ ok: false, reason: 'bad-policy-value' });
});

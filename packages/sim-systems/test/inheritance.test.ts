import { coins, dayOfTick } from '@civilarium/contracts';
import type { Citizen, World } from '@civilarium/contracts';
import { balance, createVillage, HALL, knownFromStart, openTreasury, post, TREASURY } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { die } from '../death.ts';

// Phase 4 Task 2, decision 4: at death the wallet goes to the household's other adults in equal shares, the remainder
// to the lowest ID; with no adult, to the youngest member; with nobody, to the treasury (the hall before Currency).

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const coinsOf = (world: World, name: string) => balance(world, named(world, name).walletId, 'coins');
const allCoins = (world: World) => Object.values(world.accounts).reduce((s, b) => s + (b.coins ?? 0), 0);
/** Sets a wallet to an exact sum through the ledger, so totals stay explained. */
const fund = (world: World, name: string, hundredths: number) => {
  const wallet = named(world, name).walletId;
  const held = balance(world, wallet, 'coins');
  if (held > 0) post(world, { causeId: 'test', transfers: [{ source: wallet, destination: 'external:test', commodity: 'coins', quantity: coins(held / 100) }] });
  if (hundredths > 0) post(world, { causeId: 'test', transfers: [{ source: 'external:test', destination: wallet, commodity: 'coins', quantity: coins(hundredths / 100) }] });
};
const makeAdult = (world: World, name: string) => {
  const day = dayOfTick(world.tick);
  world.citizens = world.citizens.map((c) => (c.name === name ? { ...c, birthDay: day - 20 * 360 } : c));
};

test('two other adults share the wallet equally, the odd hundredth to the lower ID, with a logged cause', () => {
  const world = createVillage('aurel');
  makeAdult(world, 'Mira');
  fund(world, 'Corin', 1001);
  const before = allCoins(world);
  const [elara, mira, corin] = ['Elara', 'Mira', 'Corin'].map((n) => named(world, n));
  const start = [coinsOf(world, 'Elara'), coinsOf(world, 'Mira')];
  die(world, corin?.id ?? 0 as never);
  const lower = (elara?.id ?? 0) < (mira?.id ?? 0) ? 'Elara' : 'Mira';
  expect(coinsOf(world, 'Corin')).toBe(0);
  expect(coinsOf(world, lower) - (lower === 'Elara' ? start[0] ?? 0 : start[1] ?? 0)).toBe(501);
  expect(allCoins(world)).toBe(before);
  const entries = world.ledger.filter((e) => e.causeId === `inheritance:${corin?.id}`);
  expect(entries.map((e) => e.quantity).sort((a, b) => a - b)).toEqual([500, 501]);
});

test('with no other adult, the youngest member inherits', () => {
  const world = createVillage('aurel');
  die(world, named(world, 'Elara').id);
  fund(world, 'Corin', 300);
  const corin = named(world, 'Corin');
  const children = world.citizens.filter((c) => c.status === 'living' && c.householdId === corin.householdId && c.id !== corin.id);
  const youngest = [...children].sort((a, b) => b.birthDay - a.birthDay || a.id - b.id)[0];
  if (!youngest || children.length < 2) throw new Error('the test needs two children');
  const before = children.map((c) => balance(world, c.walletId, 'coins'));
  die(world, corin.id);
  expect(children.map((c, i) => balance(world, c.walletId, 'coins') - (before[i] ?? 0))).toEqual(children.map((c) => (c.id === youngest.id ? 300 : 0)));
});

test('with nobody left, the coins go to the hall, or the treasury after Currency', () => {
  const before = createVillage('aurel');
  const hall = balance(before, HALL, 'coins');
  fund(before, 'Elara', 250);
  const household = named(before, 'Elara').householdId;
  const members = before.households.find((h) => h.id === household)?.memberIds ?? [];
  // Everyone else dies first, with empty wallets, so only Elara's coins are left to place.
  for (const id of members) if (id !== named(before, 'Elara').id) { fund(before, before.citizens.find((c) => c.id === id)?.name ?? '', 0); die(before, id); }
  die(before, named(before, 'Elara').id);
  expect(balance(before, HALL, 'coins') - hall).toBe(250);

  const after = createVillage('aurel');
  knownFromStart(after, ['currency']);
  openTreasury(after);
  const treasury = balance(after, TREASURY, 'coins');
  for (const id of after.households.find((h) => h.id === household)?.memberIds ?? []) {
    if (id !== named(after, 'Elara').id) { fund(after, after.citizens.find((c) => c.id === id)?.name ?? '', 0); die(after, id); }
  }
  fund(after, 'Elara', 250);
  die(after, named(after, 'Elara').id);
  expect(balance(after, TREASURY, 'coins') - treasury).toBe(250);
});

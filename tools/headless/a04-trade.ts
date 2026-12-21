import { allocateId, coins, units } from '@civilarium/contracts';
import type { BuildingId, Command, World } from '@civilarium/contracts';
import { applyCommand, auditLedger, balance, createVillage, knownFromStart, openTreasury, post, TREASURY, walletsOf } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

const funds = (world: World, memberIds: readonly number[]): number =>
  walletsOf(world, memberIds as never).reduce((s, w) => s + balance(world, w, 'coins'), 0);

/**
 * A04: repeat one 20-coin sale and resend its command (TDD section 11). Phase 3 decision 4: a scripted sale between
 * two households through the market's matching and fee code. The seller's household store is given 10 food from a
 * named outside source first, and the buyer's wallets 20 coins, so the sale is the only thing that moves.
 */
export function a04Trade(feePercent = 5): void {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  openTreasury(world);
  world.policy = { ...world.policy, marketFeePercent: feePercent };
  const fee = coins((20 * feePercent) / 100);
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type: 'market', tileId: 37 as never, assignedIds: [], remainder: 0 });
  const [seller, buyer] = world.households;
  if (!seller || !buyer) throw new Error('two households needed');
  const buyerWallet = walletsOf(world, buyer.memberIds)[0];
  if (!buyerWallet) throw new Error('the buyer has no wallet');
  post(world, {
    causeId: 'a04-setup',
    transfers: [
      { source: 'external:a04', destination: seller.inventoryId, commodity: 'food', quantity: units(10) },
      { source: 'external:a04', destination: buyerWallet, commodity: 'coins', quantity: coins(20) },
    ],
  });
  const before = { seller: funds(world, seller.memberIds), buyer: funds(world, buyer.memberIds), treasury: balance(world, TREASURY, 'coins') };
  const sale: Command = {
    type: 'SellGoods', seq: world.lastSequence + 1, tick: world.tick,
    sellerId: seller.id, buyerId: buyer.id, commodity: 'food', quantity: units(10), price: coins(20),
  };
  const first = applyCommand(world, sale, citizenRules);
  const again = applyCommand(world, sale, citizenRules);
  check(first.ok, `the sale was refused: ${first.ok ? '' : first.reason}`);
  check(!again.ok && again.reason === 'stale-sequence', 'the resent command was not refused as stale');
  const exchanges = world.ledger.filter((e) => e.causeId === `command:${sale.seq}` && e.commodity === 'food');
  check(exchanges.length === 1, `expected one exchange, got ${exchanges.length}`);
  check(funds(world, seller.memberIds) - before.seller === coins(20) - fee, `the seller did not gain ${20 - fee / 100}`);
  check(before.buyer - funds(world, buyer.memberIds) === coins(20), 'the buyer did not lose 20');
  check(balance(world, TREASURY, 'coins') - before.treasury === fee, `the treasury did not gain ${fee / 100}`);
  check(balance(world, buyer.inventoryId, 'food') === units(10) && balance(world, seller.inventoryId, 'food') === 0, 'the food did not move');
  check(auditLedger(world).length === 0, 'ledger problems');
}

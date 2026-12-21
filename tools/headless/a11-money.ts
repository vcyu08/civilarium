import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { MARKET } from '@civilarium/content';
import { auditLedger, balance, costOf, createVillage, knownFromStart, runUntil, TREASURY, WAGE_POOL, walletsOf } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

const islandCoins = (world: World): number =>
  Object.keys(world.accounts).reduce((sum, account) => sum + balance(world, account as `store:${string}`, 'coins'), 0);

/**
 * A11: run 360 days after Currency at default policies (TDD section 11). Aurel starts with Currency known and plays
 * passively under the game's rules. Each day: the island's coins change only by the day's logged outside sources and
 * sinks (arrivals bring coins and departures take theirs; TDD section 06, "the total changes only through logged
 * sources and sinks"), the day's wages equal its food receipts, the wage pool ends empty, and no account is negative.
 * And food stays at 0.6 while every household can afford its need.
 */
export function a11Money(taxPercent = 0): void {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency', ...(taxPercent === 20 ? ['ledgers' as const] : [])]);
  world.policy = { ...world.policy, incomeTaxPercent: taxPercent };
  let taxTotal = 0;
  let coins = islandCoins(world);
  let receiptsTotal = 0;
  let allAfford = true;
  for (let day = 1; day <= 360; day += 1) {
    const from = world.ledger.length;
    allAfford &&= world.households.every((h) => {
      const wallets = walletsOf(world, h.memberIds);
      const funds = wallets.reduce((s, w) => s + balance(world, w, 'coins'), 0);
      return costOf(wallets.length * 1000, world.foodPrice) <= funds;
    });
    runUntil(world, [], firstTickOfDay(gameDay(day + 1)), citizenRules);
    if (allAfford) check(world.foodPrice === MARKET.startingPrice, `day ${day}: every household could afford its food, yet the price moved to ${world.foodPrice / 10_000}`);
    const today = world.ledger.slice(from).filter((e) => e.commodity === 'coins');
    const outside = today.reduce((sum, e) => sum + (e.source.startsWith('external:') ? e.quantity : 0) - (e.destination.startsWith('external:') ? e.quantity : 0), 0);
    const now = islandCoins(world);
    check(now === coins + outside, `day ${day}: coins ${now / 100}, expected ${(coins + outside) / 100}`);
    coins = now;
    const receipts = today.filter((e) => e.destination === WAGE_POOL).reduce((sum, e) => sum + e.quantity, 0);
    const wages = today.filter((e) => e.source === WAGE_POOL).reduce((sum, e) => sum + e.quantity, 0);
    check(wages === receipts, `day ${day}: wages ${wages / 100} but receipts ${receipts / 100}`);
    // Phase 4 Task 4: each worker's tax is the rounded-down share of their gross wage, taken in the same transaction.
    for (const paid of today.filter((e) => e.source === WAGE_POOL)) {
      const taken = today.filter((e) => e.causeId === 'wages' && e.source === paid.destination && e.destination === TREASURY && e.transactionId === paid.transactionId)
        .reduce((sum, e) => sum + e.quantity, 0);
      check(taken === Math.floor((paid.quantity * taxPercent) / 100), `day ${day}: ${paid.destination} paid ${taken / 100} tax on ${paid.quantity / 100}`);
      taxTotal += taken;
    }
    check(balance(world, WAGE_POOL, 'coins') === 0, `day ${day}: the wage pool kept a balance`);
    receiptsTotal += receipts;
    for (const [account, held] of Object.entries(world.accounts)) check(held.coins >= 0, `day ${day}: ${account} is negative`);
  }
  check(receiptsTotal > 0, 'no food was ever sold');
  check((taxTotal > 0) === (taxPercent > 0), `tax at ${taxPercent}% collected ${taxTotal / 100}`);
  check(balance(world, TREASURY, 'coins') >= 0, 'the treasury is negative');
  check(auditLedger(world).length === 0, 'ledger problems');
}

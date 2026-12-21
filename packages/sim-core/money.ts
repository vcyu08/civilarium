import { dailyNeed, MONEY } from '@civilarium/content';
import { centicoins } from '@civilarium/contracts';
import type { CitizenId, StoreAccount, Transfer, World, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import { isDiscovered } from './known.ts';
import { balance, openStore, post } from './ledger.ts';
import { livingCitizens } from './people.ts';
import { shiftLabor } from './skill.ts';
import { shiftsAt } from './staffing.ts';

// Phase 3 Task 6, the island budget (TDD section 06). After Currency the hall keeps a wage pool and a treasury. Each
// day households pay for the food they eat into the wage pool, and at day close the pool pays all of it to that day's
// workers by effective labor (M14), so it never holds a balance. The treasury starts with the hall's public coins.

export const WAGE_POOL: StoreAccount = 'store:wage-pool';
export const TREASURY: StoreAccount = 'store:treasury';

export const hasCurrency = (world: WorldView): boolean => isDiscovered(world, 'currency');

/** Opens the two accounts the first day Currency is known, and moves the hall's public coins to the treasury. */
export function openTreasury(world: World): void {
  if (!hasCurrency(world) || world.accounts[TREASURY]) return;
  openStore(world, WAGE_POOL);
  openStore(world, TREASURY);
  const coins = balance(world, HALL, 'coins');
  if (coins > 0) post(world, { causeId: 'currency', transfers: [{ source: HALL, destination: TREASURY, commodity: 'coins', quantity: centicoins(coins) }] });
}

/** The cost of food in hundredths of a coin, rounded down so a buyer never pays for a part they do not get. */
export const priceOf = (food: number): number => Math.floor((food * MONEY.foodPrice) / 1000);

/** The coins a household holds: its living members' wallets pooled (TDD section 06). */
export function householdFunds(world: WorldView, memberIds: readonly CitizenId[]): number {
  return walletsOf(world, memberIds).reduce((sum, wallet) => sum + balance(world, wallet, 'coins'), 0);
}

function walletsOf(world: WorldView, memberIds: readonly CitizenId[]): StoreAccount[] {
  const living = new Set(livingCitizens(world).map((c) => c.id));
  return world.citizens.filter((c) => living.has(c.id) && memberIds.includes(c.id)).map((c) => c.walletId);
}

/**
 * Before the day's meals: each household, in ID order, pays for the food it will eat, as far as the hall has food
 * and its wallets reach, drawing from its members' wallets in ID order. What it cannot afford it still eats.
 * PHASE-3 Task 7: the reserve grants that food and the price moves with M03.
 */
export function sellFood(world: World): void {
  if (!hasCurrency(world)) return;
  openTreasury(world);
  let stock = balance(world, HALL, 'food');
  for (const household of world.households) {
    const wallets = walletsOf(world, household.memberIds);
    const need = Math.min(stock, wallets.length * dailyNeed.food);
    stock -= need;
    let owed = Math.min(priceOf(need), wallets.reduce((sum, w) => sum + balance(world, w, 'coins'), 0));
    const transfers = wallets.flatMap((wallet): Transfer[] => {
      const pay = Math.min(owed, balance(world, wallet, 'coins'));
      owed -= pay;
      return pay > 0 ? [{ source: wallet, destination: WAGE_POOL, commodity: 'coins', quantity: centicoins(pay) }] : [];
    });
    if (transfers.length > 0) post(world, { causeId: `food-sale:${household.id}`, transfers });
  }
}

/**
 * Day close: the wage pool pays all it holds to the day's workers in proportion to effective labor. Shares are
 * rounded down and the hundredths left over go to the largest remainders, ties to the lowest citizen ID, so wages
 * equal receipts exactly. With nobody at work, the day's receipts go to the treasury.
 */
export function payWages(world: World): void {
  if (!world.accounts[WAGE_POOL]) return;
  const pool = balance(world, WAGE_POOL, 'coins');
  if (pool === 0) return;
  const labor = new Map<CitizenId, number>();
  for (const building of world.buildings) {
    for (const shift of shiftsAt(world, building)) {
      const worked = shiftLabor(world, building, shift);
      if (worked > 0) labor.set(shift.citizenId, (labor.get(shift.citizenId) ?? 0) + worked);
    }
  }
  const total = [...labor.values()].reduce((sum, l) => sum + l, 0);
  if (total === 0) {
    post(world, { causeId: 'wages-unpaid', transfers: [{ source: WAGE_POOL, destination: TREASURY, commodity: 'coins', quantity: centicoins(pool) }] });
    return;
  }
  const shares = [...labor].sort(([a], [b]) => a - b).map(([citizenId, l]) => {
    const exact = BigInt(pool) * BigInt(l);
    return { citizenId, pay: Number(exact / BigInt(total)), rest: exact % BigInt(total) };
  });
  let left = pool - shares.reduce((sum, s) => sum + s.pay, 0);
  for (const s of [...shares].sort((a, b) => (a.rest === b.rest ? a.citizenId - b.citizenId : a.rest > b.rest ? -1 : 1))) {
    if (left === 0) break;
    s.pay += 1;
    left -= 1;
  }
  const wallet = new Map(world.citizens.map((c) => [c.id, c.walletId]));
  post(world, {
    causeId: 'wages',
    transfers: shares.filter((s) => s.pay > 0).map((s): Transfer => ({
      source: WAGE_POOL, destination: wallet.get(s.citizenId) ?? WAGE_POOL, commodity: 'coins', quantity: centicoins(s.pay),
    })),
  });
}

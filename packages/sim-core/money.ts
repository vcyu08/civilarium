import { centicoins, coins, DAYS_PER_MONTH, dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { CitizenId, HouseholdId, StoreAccount, Transfer, World, WorldView } from '@civilarium/contracts';
import { dailyNeed } from './rulebook.ts';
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

/** The cost of food at a price, in hundredths of a coin, rounded down so a buyer never pays for a part they do not get. */
export const costOf = (food: number, price: number): number => Math.floor((food * price) / 100_000);

/** The most food a sum buys at a price, in thousandths of a unit. */
export const affordable = (funds: number, price: number): number => Math.floor((funds * 100_000) / price);

/** The coins a household holds: its living members' wallets pooled (TDD section 06). */
export function householdFunds(world: WorldView, memberIds: readonly CitizenId[]): number {
  return walletsOf(world, memberIds).reduce((sum, wallet) => sum + balance(world, wallet, 'coins'), 0);
}

export function walletsOf(world: WorldView, memberIds: readonly CitizenId[]): StoreAccount[] {
  const living = new Set(livingCitizens(world).map((c) => c.id));
  return world.citizens.filter((c) => living.has(c.id) && memberIds.includes(c.id)).map((c) => c.walletId);
}

/** Payments from pooled wallets in member ID order. Assumes the wallets hold `amount`. */
export function payFrom(world: WorldView, wallets: readonly StoreAccount[], amount: number, destination: StoreAccount): Transfer[] {
  let owed = amount;
  return wallets.flatMap((wallet): Transfer[] => {
    const pay = Math.min(owed, balance(world, wallet, 'coins'));
    owed -= pay;
    return pay > 0 ? [{ source: wallet, destination, commodity: 'coins', quantity: centicoins(pay) }] : [];
  });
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
  world.payroll = { receipts: pool, labor: total, median: 0 };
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
  const sorted = shares.map((s) => s.pay).sort((a, b) => a - b);
  // The lower middle wage of an even count, so the median is a wage someone was paid.
  world.payroll = { receipts: pool, labor: total, median: sorted[Math.floor((sorted.length - 1) / 2)] ?? 0 };
  const wallet = new Map(world.citizens.map((c) => [c.id, c.walletId]));
  // Phase 4 decision 2: income tax comes off each wage in the same transaction, rounded down for the treasury, so the
  // ledger shows the gross wage paid and the tax taken from it.
  const rate = world.policy.incomeTaxPercent;
  post(world, {
    causeId: 'wages',
    transfers: shares.filter((s) => s.pay > 0).flatMap((s): Transfer[] => {
      const to = wallet.get(s.citizenId) ?? WAGE_POOL;
      const tax = Math.floor((s.pay * rate) / 100);
      return [
        { source: WAGE_POOL, destination: to, commodity: 'coins', quantity: centicoins(s.pay) },
        ...(tax > 0 ? [{ source: to, destination: TREASURY, commodity: 'coins' as const, quantity: centicoins(tax) }] : []),
      ];
    }),
  });
}

/**
 * Phase 3 decision 6: the daily wage a worker giving `labor` would expect after the hire, from the last payroll's
 * receipts shared over its labor with theirs added, less any labor of theirs already counted. In hundredths.
 */
export function expectedWage(world: WorldView, labor: number, counted = 0): number {
  const total = world.payroll.labor - counted + labor;
  return total <= 0 ? 0 : Number((BigInt(world.payroll.receipts) * BigInt(labor)) / BigInt(total));
}

/**
 * M09's income benefit for a job, in thousandths: the expected wage over twice the median, capped at 1. Before
 * Currency, or before any wage has been paid, it is the table's 0.5 everywhere (Phase 2 decision 3).
 */
export function incomeBenefit(world: WorldView, wage: number, table: number): number {
  if (!hasCurrency(world) || world.payroll.median <= 0) return table;
  return Math.min(1000, Math.floor((1000 * wage) / (2 * world.payroll.median)));
}

/**
 * Month close (Phase 4 decision 3): each household's budget is its plan for the coming month, the food its members need
 * for 30 days at the ration and today's price. Food is free before Currency, so it is 0, and water is free throughout.
 * The budget is a view and a target, not an account, so no coin is counted twice.
 */
export function planBudgets(world: World): void {
  const priced = hasCurrency(world);
  world.households = world.households.map((h) => {
    const need = Math.floor((h.memberIds.length * DAYS_PER_MONTH * dailyNeed.food * world.policy.rationPercent) / 100);
    return { ...h, budget: centicoins(priced ? costOf(need, world.foodPrice) : 0) };
  });
}

export interface HouseholdBudget {
  readonly id: HouseholdId;
  readonly memberIds: readonly CitizenId[];
  /** The month plan set at the last month close, in hundredths. */
  readonly budget: number;
  /** The members' wallets pooled. */
  readonly funds: number;
  /** Wages paid to the members over the last 30 days, before any tax. */
  readonly income: number;
}

/** The households with anyone in them, by ID, each with its budget, funds and income (GDD section 04). */
export function householdBudgets(world: WorldView): HouseholdBudget[] {
  const from = firstTickOfDay(gameDay(Math.max(1, dayOfTick(world.tick) - DAYS_PER_MONTH)));
  const wages = world.ledger.filter((e) => e.causeId === 'wages' && e.source === WAGE_POOL && e.tick >= from && e.tick < world.tick);
  return world.households.filter((h) => h.memberIds.length > 0).sort((a, b) => a.id - b.id).map((h) => {
    const wallets = new Set(walletsOf(world, h.memberIds));
    return {
      id: h.id, memberIds: h.memberIds, budget: h.budget, funds: householdFunds(world, h.memberIds),
      income: wages.filter((e) => wallets.has(e.destination as StoreAccount)).reduce((s, e) => s + e.quantity, 0),
    };
  });
}

/** Living citizens on a course, by ID: the ones a tuition grant pays (GDD section 04). */
export const students = (world: WorldView) => livingCitizens(world).filter((c) => c.study !== null).sort((a, b) => a.id - b.id);

/**
 * What the treasury holds. Until its account opens, at the first day close after Currency, the public coins that will
 * move into it are still in the hall.
 */
export const treasuryFunds = (world: WorldView): number =>
  world.accounts[TREASURY] ? balance(world, TREASURY, 'coins') : balance(world, HALL, 'coins');

/**
 * The treasury's liabilities (Phase 4 decision 1): the grants due at the next month close, at the grant in force or
 * the one asked for. Construction materials are reserved in the hall's goods when a project is approved, not in coins.
 */
export const committedCoins = (world: WorldView, grant = world.pendingPolicy.tuitionGrant ?? world.policy.tuitionGrant): number =>
  hasCurrency(world) ? students(world).length * coins(grant) : 0;

/**
 * Month close: the treasury pays each student the tuition grant, in ID order, one transfer each, cause `tuition-grant`.
 * A grant it can no longer meet is cut, never paid into a negative balance; the students cut are returned, for the
 * game's rules to record.
 */
export function payGrants(world: World): CitizenId[] {
  const grant = coins(world.policy.tuitionGrant);
  if (grant === 0 || !hasCurrency(world) || !world.accounts[TREASURY]) return [];
  const cut: CitizenId[] = [];
  for (const student of students(world)) {
    if (balance(world, TREASURY, 'coins') < grant) { cut.push(student.id); continue; }
    post(world, { causeId: 'tuition-grant', transfers: [{ source: TREASURY, destination: student.walletId, commodity: 'coins', quantity: grant }] });
  }
  return cut;
}

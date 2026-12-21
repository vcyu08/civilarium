import { dailyNeed, LEDGERS_TAX_BAND, MARKET, POLICY_CHOICES, POLICY_FIELDS } from '@civilarium/content';
import { centicoins, dayOfTick, firstTickOfDay, gameDay, milliunits } from '@civilarium/contracts';
import type { CommandRefusal, SellGoods, SetPolicy, Transfer, World, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import type { Plan } from './clock.ts';
import { balance, post } from './ledger.ts';
import { exp } from './math.ts';
import { isDiscovered } from './known.ts';
import { affordable, costOf, hasCurrency, openTreasury, payFrom, TREASURY, WAGE_POOL, walletsOf, students, committedCoins } from './money.ts';
import { livingCitizens, population } from './people.ts';

// Phase 3 Task 7: the staple market and the reserve (TDD M03; GDD section 05).

/** The food a household attempts to eat today: one a member, times the ration. */
const rationed = (world: WorldView, members: number): number => Math.floor((members * dailyNeed.food * world.policy.rationPercent) / 100);

/** What the reserve holds back from sale: so many days of the residents' full need. */
export const reserveOf = (world: WorldView): number => world.policy.foodReserveDays * population(world) * dailyNeed.food;

/** M03: p′ = clamp(p·exp[λ(D − S)/(D + S + ε)], 0.1p₀, 10p₀). With D and S both 0, or equal, p stays. */
export function nextPrice(price: number, demand: number, supply: number): number {
  if (demand === supply) return price;
  const moved = Math.round(price * exp((MARKET.lambda * (demand - supply)) / (demand + supply + MARKET.epsilon)));
  return Math.min(MARKET.ceiling, Math.max(MARKET.floor, moved));
}

export interface MarketDay {
  readonly demand: number;
  readonly supply: number;
  /** Households whose wallets could not pay for their need at the day's price. */
  readonly shortOfMoney: number;
}

/**
 * Day close after Currency, in place of the food part of daily needs. The hall offers the day's rationed need,
 * capped by stock above the reserve. Households buy what they can afford in ID order at the posted price, each
 * purchase posting food and coins together. Need still unmet is granted from the stores, reserve included, so a
 * reserve prevents sale but always allows emergency meals. The price then moves by M03.
 */
export function marketDay(world: World): MarketDay {
  openTreasury(world);
  const price = world.foodPrice;
  const households = world.households.map((h) => ({ id: h.id, wallets: walletsOf(world, h.memberIds) })).filter((h) => h.wallets.length > 0);
  const needs = households.map((h) => rationed(world, h.wallets.length));
  const supply = Math.min(needs.reduce((s, n) => s + n, 0), Math.max(0, balance(world, HALL, 'food') - reserveOf(world)));
  const funds = households.map((h) => h.wallets.reduce((s, w) => s + balance(world, w, 'coins'), 0));
  const wants = needs.map((need, i) => Math.min(need, affordable(funds[i] ?? 0, price)));
  const demand = wants.reduce((s, w) => s + w, 0);
  let offered = supply;
  let eaten = 0;
  households.forEach((h, i) => {
    const food = Math.min(wants[i] ?? 0, offered);
    const cost = costOf(food, price);
    if (food === 0) return;
    offered -= food;
    eaten += food;
    post(world, {
      causeId: `food-sale:${h.id}`,
      transfers: [
        { source: HALL, destination: 'external:consumed', commodity: 'food', quantity: milliunits(food) },
        ...payFrom(world, h.wallets, cost, WAGE_POOL),
      ],
    });
  });
  const unmet = needs.reduce((s, n) => s + n, 0) - eaten;
  const granted = Math.min(unmet, balance(world, HALL, 'food'));
  if (granted > 0) post(world, { causeId: 'emergency-food', transfers: [{ source: HALL, destination: 'external:consumed', commodity: 'food', quantity: milliunits(granted) }] });
  eaten += granted;
  const fullNeed = livingCitizens(world).length * dailyNeed.food;
  if (eaten < fullNeed) world.shortages.push({ tick: world.tick, commodity: 'food', quantity: milliunits(fullNeed - eaten) });
  world.foodPrice = nextPrice(price, demand, supply);
  return { demand, supply, shortOfMoney: needs.filter((need, i) => (wants[i] ?? 0) < need).length };
}

/** Dawn: policy changes made since the last dawn take effect (GDD section 05, "Apply changes next dawn"). */
export function applyPolicies(world: World): void {
  if (Object.keys(world.pendingPolicy).length === 0) return;
  world.policy = { ...world.policy, ...world.pendingPolicy };
  world.pendingPolicy = {};
}

export function planPolicy(_world: WorldView, { seq, policy, value }: SetPolicy): Plan<CommandRefusal> {
  if (!Object.hasOwn(POLICY_CHOICES, policy)) return { ok: false, reason: 'unknown-policy' };
  if (!(POLICY_CHOICES[policy] as readonly number[]).includes(value)) return { ok: false, reason: 'bad-policy-value' };
  const { field, currency } = POLICY_FIELDS[policy];
  if (currency && !hasCurrency(_world)) return { ok: false, reason: 'needs-technology' };
  if (policy === 'incomeTax' && value === LEDGERS_TAX_BAND && !isDiscovered(_world, 'ledgers')) return { ok: false, reason: 'needs-technology' };
  // Phase 4 decision 1: grants may not promise more than the treasury holds.
  if (policy === 'tuitionGrant' && committedCoins(_world, value) > balance(_world, TREASURY, 'coins')) return { ok: false, reason: 'over-commitment' };
  const change = { [field]: value };
  return { ok: true, causeId: `command:${seq}`, transfers: [], commit: (next) => { next.pendingPolicy = { ...next.pendingPolicy, ...change }; return undefined; } };
}

/**
 * A private sale (A04): the buyer's pooled wallets pay the price, the seller's first living member receives it less
 * the 5% fee, rounded down, and the treasury the fee. Goods move between the households' stores. One transaction,
 * so a sale the buyer cannot pay for, or the seller cannot supply, moves nothing.
 */
export function planSale(world: WorldView, { seq, sellerId, buyerId, commodity, quantity, price }: SellGoods): Plan<CommandRefusal> {
  if (!hasCurrency(world)) return { ok: false, reason: 'needs-technology' };
  if (!world.buildings.some((b) => b.type === 'market')) return { ok: false, reason: 'no-market' };
  const seller = world.households.find((h) => h.id === sellerId);
  const buyer = world.households.find((h) => h.id === buyerId);
  if (!seller || !buyer) return { ok: false, reason: 'unknown-household' };
  const sellerWallet = walletsOf(world, seller.memberIds)[0];
  const buyerWallets = walletsOf(world, buyer.memberIds);
  if (sellerId === buyerId || !sellerWallet || buyerWallets.length === 0 || quantity <= 0 || price <= 0) return { ok: false, reason: 'bad-order' };
  const fee = Math.floor((price * world.policy.marketFeePercent) / 100);
  const funds = buyerWallets.reduce((s, w) => s + balance(world, w, 'coins'), 0);
  // Ask the ledger to refuse a sale the buyer cannot afford, by asking for the whole price from the first wallet.
  const payments: Transfer[] = funds >= price ? payFrom(world, buyerWallets, price, sellerWallet) : [{ source: buyerWallets[0] ?? sellerWallet, destination: sellerWallet, commodity: 'coins', quantity: centicoins(price) }];
  return {
    ok: true, causeId: `command:${seq}`,
    transfers: [
      { source: seller.inventoryId, destination: buyer.inventoryId, commodity, quantity },
      ...payments,
      ...(fee > 0 ? [{ source: sellerWallet, destination: TREASURY, commodity: 'coins' as const, quantity: centicoins(fee) }] : []),
    ],
  };
}

export interface BudgetView {
  readonly currency: boolean;
  readonly treasury: number;
  /** Ten-thousandths of a coin a unit. */
  readonly foodPrice: number;
  readonly payroll: World['payroll'];
  readonly workersPaid: number;
  readonly policy: World['policy'];
  readonly pending: World['pendingPolicy'];
  readonly reserve: number;
  /** Households whose wallets cannot pay for a day's food at today's price (GDD section 02). */
  readonly shortOfMoney: number;
  /** Citizens on a course: what a tuition grant would pay (Phase 4 Task 3). */
  readonly students: number;
  /** Market fees the treasury received in the last 30 days, in hundredths. */
  readonly feesMonth: number;
  /** Grants due at the next month close (Phase 4 decision 1), and the treasury less them. */
  readonly committed: number;
  readonly uncommitted: number;
}

/** The budget panel (Phase 3 Task 10): wages, treasury, prices and the reserve controls. */
export function budgetView(world: WorldView): BudgetView {
  const lastPay = [...world.ledger].reverse().find((e) => e.causeId === 'wages');
  const paidAt = lastPay?.tick;
  const short = world.households.filter((h) => {
    const wallets = walletsOf(world, h.memberIds);
    return wallets.length > 0 && wallets.reduce((s, w) => s + balance(world, w, 'coins'), 0) < costOf(rationed(world, wallets.length), world.foodPrice);
  }).length;
  return {
    currency: hasCurrency(world), treasury: world.accounts[TREASURY] ? balance(world, TREASURY, 'coins') : balance(world, HALL, 'coins'),
    foodPrice: world.foodPrice, payroll: world.payroll,
    workersPaid: paidAt === undefined ? 0 : world.ledger.filter((e) => e.causeId === 'wages' && e.source === WAGE_POOL && e.tick === paidAt).length,
    policy: world.policy, pending: world.pendingPolicy, reserve: reserveOf(world), shortOfMoney: hasCurrency(world) ? short : 0,
    students: students(world).length,
    committed: committedCoins(world),
    uncommitted: (world.accounts[TREASURY] ? balance(world, TREASURY, 'coins') : 0) - committedCoins(world),
    // A sale's fee is the only coin a command sends to the treasury.
    feesMonth: world.ledger.filter((e) => e.commodity === 'coins' && e.destination === TREASURY && e.causeId.startsWith('command:')
      && e.tick >= firstTickOfDay(gameDay(Math.max(1, dayOfTick(world.tick) - 30)))).reduce((s, e) => s + e.quantity, 0),
  };
}

import { STOCK_NAMES, STOCKS } from '@civilarium/content';
import type { Stock } from '@civilarium/content';
import { milliunits } from '@civilarium/contracts';
import type { StoreAccount, Transfer, World, WorldView } from '@civilarium/contracts';
import { balance, openStore, post } from './ledger.ts';

// Phase 5 Task 1: M10's coupled stocks (TDD section 08), decisions 1 and 3. Fish and forest are island-wide stores,
// opened from `external:habitat`. Each day's regrowth is worked out from the stock as it stood when the day's settlement
// opened, and posted from `external:regrowth` after settlement, so no building's place in the order changes it.

export const stockAccount = (stock: Stock): StoreAccount => `store:stock:${stock}`;
/** A renewable stock is the island's habitat, not goods anyone holds. */
export const isStockAccount = (account: string): boolean => account.startsWith('store:stock:');

/** aR(1 − R/B) in milliunits, with a in thousandths, rounded down. B = 0 gives 0 (TDD M10). */
export function regrowth(level: number, capacity: number, rate: number): number {
  if (capacity <= 0 || level <= 0 || level >= capacity) return 0;
  return Math.floor((rate * level * (capacity - level)) / (1000 * capacity));
}

/** Opens any stock not yet open, at its opening level or the one given (a fixture's start). */
export function openStocks(world: World, levels: Partial<Record<Stock, number>> = {}): void {
  const fresh = STOCK_NAMES.filter((s) => !world.accounts[stockAccount(s)]);
  if (fresh.length === 0) return;
  for (const s of fresh) openStore(world, stockAccount(s));
  const transfers = fresh.flatMap((s): Transfer[] => {
    const quantity = levels[s] ?? STOCKS[s].opening;
    return quantity > 0 ? [{ source: 'external:habitat', destination: stockAccount(s), commodity: STOCKS[s].commodity, quantity: milliunits(quantity) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'habitat', transfers });
}

export const stockLevel = (world: WorldView, stock: Stock): number =>
  world.accounts[stockAccount(stock)] ? balance(world, stockAccount(stock), STOCKS[stock].commodity) : 0;

/** The opening ecology buffer: every stock as settlement begins. Opens the stocks on a world's first day. */
export function openingLevels(world: World): Record<Stock, number> {
  openStocks(world);
  return Object.fromEntries(STOCK_NAMES.map((s) => [s, stockLevel(world, s)])) as Record<Stock, number>;
}

/** After settlement: each stock grows by aR(1 − R/B) on its opening R, never past B (R′ = clamp(R + g − h, 0, B)). */
export function regrow(world: World, opening: Readonly<Record<Stock, number>>): void {
  const transfers = STOCK_NAMES.flatMap((s): Transfer[] => {
    const { capacity, regrowth: rate, commodity } = STOCKS[s];
    const quantity = Math.min(regrowth(opening[s], capacity, rate), capacity - stockLevel(world, s));
    return quantity > 0 ? [{ source: 'external:regrowth', destination: stockAccount(s), commodity, quantity: milliunits(quantity) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'regrowth', transfers });
}

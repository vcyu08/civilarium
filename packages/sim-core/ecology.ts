import { EFFECTS, STOCK_NAMES, STOCKS } from '@civilarium/content';
import { isDiscovered } from './research.ts';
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

/**
 * Phase 5 decision 2: the TDD's conflict rule for a scarce stock. Each request is met in full when the stock allows;
 * otherwise each gets its proportional share rounded down, and the milliunits left go one each by largest fractional
 * remainder, then by lower ID. Worked in ID order, so the order buildings are listed in cannot change a share.
 */
export function shareStock(available: number, requests: readonly { readonly id: number; readonly quantity: number }[]): Map<number, number> {
  const sorted = [...requests].sort((a, b) => a.id - b.id);
  const total = sorted.reduce((s, r) => s + r.quantity, 0);
  if (total <= available) return new Map(sorted.map((r) => [r.id, r.quantity]));
  const room = Math.max(0, available);
  // Products stay below 2^53: a day's request and a stock are each at most a few million milliunits.
  const shares = sorted.map((r) => ({ id: r.id, base: Math.floor((room * r.quantity) / total), rest: (room * r.quantity) % total }));
  let left = room - shares.reduce((s, x) => s + x.base, 0);
  const granted = new Map(shares.map((x) => [x.id, x.base]));
  for (const x of [...shares].sort((a, b) => b.rest - a.rest || a.id - b.id)) {
    if (left <= 0) break;
    granted.set(x.id, x.base + 1);
    left -= 1;
  }
  return granted;
}

/**
 * The protected floor below which a stock is never harvested (Phase 5 decision 4): the forest floor policy's share of
 * the forest's habitat capacity B, so 20% keeps 100 of 500. Fish has no floor.
 */
export const stockFloor = (world: WorldView, stock: Stock): number =>
  stock === 'forest' ? Math.floor((STOCKS.forest.capacity * world.policy.forestFloorPercent) / 100) : 0;

/** a in thousandths: Forestry adds 20% to the forest's (GDD section 04). */
export const regrowthRate = (world: WorldView, stock: Stock): number =>
  stock === 'forest' && isDiscovered(world, 'forestry') ? (STOCKS.forest.regrowth * EFFECTS.forestryRegrowth) / 1000 : STOCKS[stock].regrowth;

/** The lumber camps the extraction permits allow, lowest IDs first; the rest stand idle (Phase 5 decision 6). */
export function campsAllowed(world: WorldView): Set<number> {
  const camps = world.buildings.filter((b) => b.type === 'lumberCamp').map((b) => b.id).sort((a, b) => a - b);
  return new Set(camps.slice(0, Math.max(0, world.policy.extractionPermits)));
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
    const { capacity, commodity } = STOCKS[s];
    const quantity = Math.min(regrowth(opening[s], capacity, regrowthRate(world, s)), capacity - stockLevel(world, s));
    return quantity > 0 ? [{ source: 'external:regrowth', destination: stockAccount(s), commodity, quantity: milliunits(quantity) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'regrowth', transfers });
}

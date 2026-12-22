import { EFFECTS, recipeOf, STOCK_NAMES, STOCKS } from '@civilarium/content';
import type { StockRule } from '@civilarium/content';
import { AQUIFER, AQUIFER_FLOOR, RIVAL_STOCK_NAMES } from '@civilarium/content/rival';
import { bonusAt, recipeIn } from './discoveries.ts';
import { dailyOutput } from './production.ts';
import { isDiscovered } from './research.ts';
import type { Stock } from '@civilarium/content';
import { dayOfTick, milliunits, TICKS_PER_DAY } from '@civilarium/contracts';
import type { StoreAccount, TileId, Transfer, World, WorldView } from '@civilarium/contracts';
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
 * the forest's habitat capacity B, so 20% keeps 100 of 500. The aquifer keeps a fixed quarter of its capacity (the
 * designer's decision after the Phase 9 rival sweep). Fish has no floor.
 */
export const stockFloor = (world: WorldView, stock: Stock): number =>
  stock === 'forest' ? Math.floor((RULES.forest.capacity * world.policy.forestFloorPercent) / 100)
    : stock === 'aquifer' ? aquiferFloor() : 0;

/** The aquifer's protected floor in milliunits: 2,000 of 8,000. */
export const aquiferFloor = (): number => Math.floor((RULES.aquifer.capacity * AQUIFER_FLOOR) / 1000);

/** a in thousandths: Forestry adds 20% to the forest's (GDD section 04). */
export const regrowthRate = (world: WorldView, stock: Stock): number =>
  stock === 'forest' && isDiscovered(world, 'forestry') ? (RULES.forest.regrowth * EFFECTS.forestryRegrowth) / 1000 : RULES[stock].regrowth;

/** The lumber camps the extraction permits allow, lowest IDs first; the rest stand idle (Phase 5 decision 6). */
export function campsAllowed(world: WorldView): Set<number> {
  const camps = world.buildings.filter((b) => b.type === 'lumberCamp').map((b) => b.id).sort((a, b) => a - b);
  return new Set(camps.slice(0, Math.max(0, world.policy.extractionPermits)));
}

/** Every stock's rule: the island's, and the aquifer a rival game adds. */
export const RULES: Readonly<Record<Stock, StockRule>> = { ...STOCKS, aquifer: AQUIFER };

/** The stocks this world has: the aquifer only in a rival game (Phase 8 decision 2). */
export const stocksIn = (world: WorldView): readonly Stock[] => (world.rival ? RIVAL_STOCK_NAMES : STOCK_NAMES);

/** Opens any stock not yet open, at its opening level or the one given (a fixture's start). */
export function openStocks(world: World, levels: Partial<Record<Stock, number>> = {}): void {
  const fresh = stocksIn(world).filter((s) => !world.accounts[stockAccount(s)]);
  if (fresh.length === 0) return;
  for (const s of fresh) openStore(world, stockAccount(s));
  const transfers = fresh.flatMap((s): Transfer[] => {
    const quantity = levels[s] ?? RULES[s].opening;
    return quantity > 0 ? [{ source: 'external:habitat', destination: stockAccount(s), commodity: RULES[s].commodity, quantity: milliunits(quantity) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'habitat', transfers });
}

/** A stock's level. One not yet opened counts at its opening level, as a seam not yet opened counts as whole. */
export const stockLevel = (world: WorldView, stock: Stock): number =>
  world.accounts[stockAccount(stock)] ? balance(world, stockAccount(stock), RULES[stock].commodity) : RULES[stock].opening;

/** The opening ecology buffer: every stock as settlement begins. Opens the stocks on a world's first day. */
export function openingLevels(world: World): Partial<Record<Stock, number>> {
  openStocks(world);
  return Object.fromEntries(stocksIn(world).map((s) => [s, stockLevel(world, s)]));
}

/** After settlement: each stock grows by aR(1 − R/B) on its opening R, never past B (R′ = clamp(R + g − h, 0, B)). */
export function regrow(world: World, opening: Readonly<Partial<Record<Stock, number>>>): void {
  const transfers = stocksIn(world).flatMap((s): Transfer[] => {
    const { capacity, commodity } = RULES[s];
    const quantity = Math.min(regrowth(opening[s] ?? stockLevel(world, s), capacity, regrowthRate(world, s)), capacity - stockLevel(world, s));
    return quantity > 0 ? [{ source: 'external:regrowth', destination: stockAccount(s), commodity, quantity: milliunits(quantity) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'regrowth', transfers });
}

// Phase 5 Task 4: why a second dock can fail (TDD M10). The preview steps the stock as the day close does, so its path
// is the simulation's, day for day, while the catch holds.

/**
 * The fish the docks ask for a day: each dock's M02 output with its offered places filled by workers of full skill
 * and ramp, as the TDD counts "two staffed docks request 30". `change` previews a dock placed on a cell, or a dock's
 * places set to a new number.
 */
export function fishRequest(world: WorldView, change: { readonly add?: TileId; readonly buildingId?: number; readonly places?: number } = {}): number {
  const base = recipeOf('dock');
  if (!base) return 0;
  const recipe = recipeIn(world, base);
  const day = dayOfTick(world.tick);
  const asks = (tileId: TileId, places: number) =>
    places <= 0 ? 0 : dailyOutput(recipe, places, day, 0, undefined, bonusAt(world, 'dock', recipe, tileId)).quantity;
  const docks = world.buildings.filter((b) => b.type === 'dock').reduce((sum, b) => {
    const places = b.id === change.buildingId && change.places !== undefined ? change.places : Math.min(recipe.jobs, b.places ?? recipe.jobs);
    return sum + asks(b.tileId, places);
  }, 0);
  return docks + (change.add === undefined ? 0 : asks(change.add, recipe.jobs));
}

/** The stock at each of the next `days` day closes, if `request` is asked every day: catch first, then regrowth. */
export function projectStock(world: WorldView, stock: Stock, request: number, days: number): number[] {
  const { capacity } = RULES[stock];
  const floor = stockFloor(world, stock);
  const rate = regrowthRate(world, stock);
  const path: number[] = [];
  let level = stockLevel(world, stock);
  for (let day = 0; day < days; day += 1) {
    const caught = Math.min(request, Math.max(0, level - floor));
    const after = level - caught;
    level = after + Math.min(regrowth(level, capacity, rate), capacity - after);
    path.push(level);
  }
  return path;
}

/**
 * Phase 5 decision 4: the recovery threshold, the lowest stock whose regrowth still meets `request`, found on the
 * rising half of aR(1 − R/B). Null when even the peak, aB/4, falls short: no stock can sustain that catch.
 */
export function recoveryThreshold(world: WorldView, stock: Stock, request: number): number | null {
  if (request <= 0) return 0;
  const { capacity } = RULES[stock];
  const rate = regrowthRate(world, stock);
  let high = Math.floor(capacity / 2);
  if (regrowth(high, capacity, rate) < request) return null;
  let low = 0;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (regrowth(middle, capacity, rate) >= request) high = middle;
    else low = middle;
  }
  return high;
}

export interface FishOutlook {
  readonly level: number;
  readonly request: number;
  /** How far the stock falls over the first day; negative while it grows. */
  readonly falling: number;
  /** The stock after 90 days of this catch. */
  readonly in90: number;
  /** The lowest stock that can sustain this catch, or null if none can. */
  readonly threshold: number | null;
}

export function fishOutlook(world: WorldView, request: number): FishOutlook {
  const level = stockLevel(world, 'fish');
  const path = projectStock(world, 'fish', request, 90);
  return { level, request, falling: level - (path[0] ?? level), in90: path.at(-1) ?? level, threshold: recoveryThreshold(world, 'fish', request) };
}

// Phase 5 Task 5: the ecology panel's numbers, read from the ledger so they cannot drift from it.

/** A stock's level at the close of each of the last `days` closed days, oldest first, replayed from the ledger. */
export function stockHistory(world: WorldView, stock: Stock, days = 30): { readonly day: number; readonly level: number }[] {
  const closed = Math.floor(world.tick / TICKS_PER_DAY);
  if (closed < 1) return [];
  const account = stockAccount(stock);
  const change = new Map<number, number>();
  let opened = false;
  for (const e of world.ledger) {
    if (e.destination !== account && e.source !== account) continue;
    opened = true;
    const day = dayOfTick(e.tick);
    change.set(day, (change.get(day) ?? 0) + (e.destination === account ? e.quantity : -e.quantity));
  }
  const levels: { day: number; level: number }[] = [];
  let level = opened ? 0 : RULES[stock].opening;
  for (let day = 1; day <= closed; day += 1) {
    level += change.get(day) ?? 0;
    levels.push({ day, level });
  }
  return levels.slice(-days);
}

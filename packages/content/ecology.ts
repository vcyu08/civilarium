import { units } from '@civilarium/contracts';
import type { Good, Milliunits, RenewableStock } from '@civilarium/contracts';

/**
 * M10's renewable stocks (TDD section 08): opening R, habitat capacity B and daily regeneration a, in thousandths.
 * Phase 5 decision 1: one island-wide stock each, held as a store.
 */
export interface StockRule {
  readonly commodity: Good;
  readonly opening: Milliunits;
  readonly capacity: Milliunits;
  readonly regrowth: number;
}

export const STOCKS = {
  fish: { commodity: 'food', opening: units(800), capacity: units(1000), regrowth: 80 },
  forest: { commodity: 'wood', opening: units(400), capacity: units(500), regrowth: 40 },
} as const satisfies Record<Exclude<RenewableStock, 'aquifer'>, StockRule>;

export type Stock = RenewableStock;
/** The island's stocks. A rival game adds the aquifer (content/rival.ts). */
export const STOCK_NAMES: readonly Stock[] = ['fish', 'forest'];

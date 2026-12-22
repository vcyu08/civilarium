import { units } from '@civilarium/contracts';
import type { WaterChoice } from '@civilarium/contracts';
import type { StockRule } from './ecology.ts';
import type { Stock } from './ecology.ts';

// Phase 8 (decisions 1 and 2): the tables only a rival game uses. They are kept out of the content index, so the island
// game's rules hash, and with it every island save, is as it was; a rival game's hash covers these as well
// (sim-core rules.ts).

/** DRAFT: the aquifer a rival game shares. Its peak sustained increment, aB/4, is 100 a day. */
export const AQUIFER: StockRule = { commodity: 'water', opening: units(6000), capacity: units(8000), regrowth: 50 };

/** A rival game's stocks: the island's and the shared aquifer. */
export const RIVAL_STOCK_NAMES: readonly Stock[] = ['fish', 'forest', 'aquifer'];

/** Phase 8 Task 1, DRAFT: the village upriver needs a fixed 20 water a day, its 20 residents', until Task 4. */
export const RIVAL_START = { waterRequest: units(20) } as const;

/** Decision 3, DRAFT: a side that conserves draws its need of the aquifer; one that extracts, this share of it. */
export const EXTRACT_SHARE = 1500;

/**
 * TDD M07: "Payoffs for CC, CE, EC and EE are (4,4), (1,6), (6,1) and (2,2). Treat these as strategy scores." Row
 * player first. They score a review; they never move water.
 */
export const PAYOFFS: Readonly<Record<WaterChoice, Readonly<Record<WaterChoice, readonly [number, number]>>>> = {
  conserve: { conserve: [4, 4], extract: [1, 6] },
  extract: { conserve: [6, 1], extract: [2, 2] },
};

/**
 * TDD M07: perceived trust is 0.8 × prior + 0.2 × the last cooperation indicator, starting at 0.5, in thousandths;
 * discounted returns use δ = 0.9 over 20 rounds.
 */
export const COOPERATION = { trustStart: 500, trustKeep: 800, discount: { over: 9, under: 10 }, rounds: 20 } as const;

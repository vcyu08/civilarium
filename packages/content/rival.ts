import { units } from '@civilarium/contracts';
import type { StockRule } from './ecology.ts';
import type { Stock } from './ecology.ts';

// Phase 8 (decisions 1 and 2): the tables only a rival game uses. They are kept out of the content index, so the island
// game's rules hash, and with it every island save, is as it was; a rival game's hash covers these as well
// (sim-core rules.ts).

/** DRAFT: the aquifer a rival game shares. Its peak sustained increment, aB/4, is 100 a day. */
export const AQUIFER: StockRule = { commodity: 'water', opening: units(6000), capacity: units(8000), regrowth: 50 };

/** A rival game's stocks: the island's and the shared aquifer. */
export const RIVAL_STOCK_NAMES: readonly Stock[] = ['fish', 'forest', 'aquifer'];

/** Phase 8 Task 1, DRAFT: the village upriver asks a fixed 20 water a day, its 20 residents' need, until Task 4. */
export const RIVAL_START = { waterRequest: units(20) } as const;

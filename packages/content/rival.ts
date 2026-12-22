import { units } from '@civilarium/contracts';
import type { Genes, WaterChoice } from '@civilarium/contracts';
import type { StockRule } from './ecology.ts';
import type { Stock } from './ecology.ts';

// Phase 8 (decisions 1 and 2): the tables only a rival game uses. They are kept out of the content index, so the island
// game's rules hash, and with it every island save, is as it was; a rival game's hash covers these as well
// (sim-core rules.ts).

/** DRAFT: the aquifer a rival game shares. Its peak sustained increment, aB/4, is 100 a day. */
export const AQUIFER: StockRule = { commodity: 'water', opening: units(6000), capacity: units(8000), regrowth: 50 };

/** A rival game's stocks: the island's and the shared aquifer. */
export const RIVAL_STOCK_NAMES: readonly Stock[] = ['fish', 'forest', 'aquifer'];

/** DRAFT: the village upriver starts with 20 people, Aurel's 1,200 food, and asks the aquifer their daily need. */
export const RIVAL_START = { people: 20, food: units(1200), waterRequest: units(20) } as const;

/** TDD M12's genes, each at the middle of [0, 1]: the rival a game starts with. */
export const NEUTRAL_GENES: Genes = {
  research: 500, conservation: 500, trade: 500, cooperation: 500, farming: 500, automation: 500, services: 500, risk: 500,
};

/**
 * Phase 8 decision 5, DRAFT for the designer's review: the rival's monthly model. Shares are in thousandths.
 * - Labor: `workShare` of its people work. Of them, `farmBase` + `farmGene` × farming + `riskGene` × (1 − risk) farm.
 * - Each farmer grows `yieldPerWorker` a day (milliunits), times the island's weather, times 1 + `automationBoost`
 *   × automation. Everyone needs one food and one water a day.
 * - Services stand at `servicesBase` + (1 − `servicesBase`) × services. Happiness is the mean of food coverage, water
 *   coverage and services.
 * - Below `leaveBelow` coverage of food or water, one person leaves a month. At `birthHappiness` or above, with
 *   `birthStoreMonths` of food stored and fewer than `peopleCap` people, one is born.
 * - Knowledge grows by `researchRate` milliunits a person a month at full research; wealth by `tradeRate`
 *   hundredths a person a month at full trade.
 */
export const RIVAL_MODEL = {
  workShare: 600, farmBase: 400, farmGene: 200, riskGene: 200, yieldPerWorker: 3_200, automationBoost: 200, servicesBase: 500,
  leaveBelow: 900, birthHappiness: 800, birthStoreMonths: 2, peopleCap: 40, researchRate: 250, tradeRate: 200,
} as const;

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

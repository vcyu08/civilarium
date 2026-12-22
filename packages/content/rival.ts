import { units } from '@civilarium/contracts';
import type { GeneName, Genes, WaterChoice } from '@civilarium/contracts';
import type { StockRule } from './ecology.ts';
import type { Stock } from './ecology.ts';

// Phase 8 (decisions 1 and 2): the tables only a rival game uses. They are kept out of the content index, so the island
// game's rules hash, and with it every island save, is as it was; a rival game's hash covers these as well
// (sim-core rules.ts).

/** Approved (Phase 8 Task 4): the aquifer a rival game shares. Its peak sustained increment, aB/4, is 100 a day. */
export const AQUIFER: StockRule = { commodity: 'water', opening: units(6000), capacity: units(8000), regrowth: 50 };

/**
 * The designer's decision after the Phase 9 rival sweep: the aquifer keeps a protected floor, this share of its
 * capacity in thousandths, which no draw goes below (0.25 × 8,000 = 2,000), so overuse rations water instead of
 * draining the aquifer for good. Logistic regrowth at the floor is 75 a day.
 */
export const AQUIFER_FLOOR = 250;

/** A rival game's stocks: the island's and the shared aquifer. */
export const RIVAL_STOCK_NAMES: readonly Stock[] = ['fish', 'forest', 'aquifer'];

/** Approved: the village upriver starts with 20 people, Aurel's 1,200 food, and asks the aquifer their daily need. */
export const RIVAL_START = { people: 20, food: units(1200), waterRequest: units(20) } as const;

/** TDD M12's genes, each at the middle of [0, 1]: the rival a game starts with. */
export const NEUTRAL_GENES: Genes = {
  research: 500, conservation: 500, trade: 500, cooperation: 500, farming: 500, automation: 500, services: 500, risk: 500,
};

/**
 * Phase 8 decision 5, approved by the designer after the Phase 9 rival sweep: the rival's monthly model. Shares are in thousandths.
 * - Labor: `workShare` of its people work. Of them, `farmBase` + `farmGene` × farming + `riskGene` × (1 − risk) farm.
 * - Each farmer grows `yieldPerWorker` a day (milliunits), times the island's weather, times 1 + `automationBoost`
 *   × automation. Everyone needs one food and one water a day.
 * - Services stand at `servicesBase` + (1 − `servicesBase`) × services. Happiness is the mean of food coverage, water
 *   coverage and services.
 * - Below `leaveBelow` coverage of food or water, one person leaves a month. At `birthHappiness` or above, with
 *   `birthStoreMonths` of food stored and fewer than `peopleCap` people, one is born.
 * - Food beyond `storeMonths` of its people's need spoils at the month's end (the designer's decision after the
 *   Phase 9 rival sweep), so a village at its cap stops hoarding.
 * - Knowledge grows by `researchRate` milliunits a person a month at full research; wealth by `tradeRate`
 *   hundredths a person a month at full trade.
 */
export const RIVAL_MODEL = {
  workShare: 600, farmBase: 400, farmGene: 200, riskGene: 200, yieldPerWorker: 3_200, automationBoost: 200, servicesBase: 500,
  leaveBelow: 900, birthHappiness: 800, birthStoreMonths: 2, storeMonths: 12, peopleCap: 40, researchRate: 250, tradeRate: 200,
} as const;

/** Decision 3, approved: a side that conserves draws its need of the aquifer; one that extracts, this share of it. */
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

export const GENE_NAMES: readonly GeneName[] = ['research', 'conservation', 'trade', 'cooperation', 'farming', 'automation', 'services', 'risk'];
/** The genes that spend: projected together onto the budget their neutral values fill (TDD M12). */
export const SPENDING_GENES: readonly GeneName[] = ['research', 'trade', 'farming', 'automation', 'services'];

/**
 * TDD M12, with the Phase 8 decision 6 readings: every five years, 16 variants on 8 training seeds over ten years; two
 * elites, tournaments of three, uniform crossover, 10% per-gene mutation by ±0.05; weights .40/.25/.20/.15 for survival,
 * welfare, ecology and output; adopt on a mean held-out gain above .02 without worse survival. Thousandths throughout.
 * `firstSpread` (approved) is the first pool: the incumbent and 15 variants with every gene moved by ±0.05.
 */
export const M12 = {
  everyYears: 5, variants: 16, trainingSeeds: 8, heldOutSeeds: 8, years: 10, elites: 2, tournament: 3,
  mutationRate: 100, mutationStep: 50, firstSpread: 1000, adoptGain: 20, budget: 2500,
  /** Phase 8 Task 10: model runs a tick while a search is under way, a fixed count so replays match (TDD section 10). */
  runsPerTick: 8,
  weights: { survival: 400, welfare: 250, ecology: 200, output: 150 },
} as const;

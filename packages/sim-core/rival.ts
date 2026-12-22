import { dailyNeed, recipeOf } from '@civilarium/content';
import { NEUTRAL_GENES, RIVAL_MODEL } from '@civilarium/content/rival';
import { DAYS_PER_MONTH, dayOfTick, multiply } from '@civilarium/contracts';
import type { Genes, RivalState, WaterChoice, WaterReview, World, WorldView } from '@civilarium/contracts';
import { rollingCoverage } from './distribution.ts';
import { RULES, stockLevel } from './ecology.ts';
import { activeEffects } from './effects.ts';
import { population } from './people.ts';
import { isDrySeason } from './view.ts';

// Phase 8 Task 4 (decision 5): the village upriver as a small monthly model, driven by its genes and by the public
// view alone (decision 7). Its numbers are DRAFT (content/rival.ts) until reviewed.

export { NEUTRAL_GENES };

/** Everything the rival may know of the world (decision 7). Task 6 proves it reads nothing else. */
export interface PublicView {
  readonly day: number;
  readonly yourPopulation: number;
  /** Your published 30-day food and water coverage, in thousandths. */
  readonly yourFood: number;
  readonly yourWater: number;
  /** The aquifer's level in milliunits, and over its capacity in thousandths. */
  readonly aquifer: number;
  readonly aquiferShare: number;
  /** The island's weather for crops today, in thousandths: the dry season and a drought cut it. */
  readonly weather: number;
  readonly reviews: readonly WaterReview[];
  readonly trust: { readonly mine: number; readonly theirs: number };
}

/** A farm's weather today, as M02 reads it, before terrain: the dry season's share, times any drought's. */
export function islandWeather(world: WorldView): number {
  const dry = isDrySeason(world) ? recipeOf('farm')?.dryYield ?? 1000 : 1000;
  return activeEffects(world, 'drought').filter((e) => e.buildingId === null).reduce((share, e) => Math.floor((share * e.permille) / 1000), dry);
}

export function publicView(world: WorldView): PublicView {
  const { capacity } = RULES.aquifer;
  return {
    day: dayOfTick(world.tick),
    yourPopulation: population(world),
    yourFood: rollingCoverage(world, 'food'),
    yourWater: rollingCoverage(world, 'water'),
    aquifer: stockLevel(world, 'aquifer'),
    aquiferShare: Math.floor((stockLevel(world, 'aquifer') * 1000) / capacity),
    weather: islandWeather(world),
    reviews: world.rival?.reviews ?? [],
    trust: world.rival?.trust ?? { mine: 500, theirs: 500 },
  };
}

const share = (part: number, whole: number): number => (whole <= 0 ? 1000 : Math.min(1000, Math.floor((part * 1000) / whole)));

/** One month of the rival: what it grows, eats and drinks, and who stays, from its state and two public readings. */
export const stepRival = (state: RivalState, inputs: Pick<PublicView, 'weather' | 'aquiferShare'>): RivalState => monthOf(state, inputs).next;

/** The same month, with the food it grew, which the search scores as output. */
export function monthOf(state: RivalState, { weather, aquiferShare }: Pick<PublicView, 'weather' | 'aquiferShare'>): { readonly next: RivalState; readonly grown: number } {
  const m = RIVAL_MODEL;
  const { genes, people } = state;
  const labor = people * m.workShare;
  const farmShare = m.farmBase + Math.floor((m.farmGene * genes.farming) / 1000) + Math.floor((m.riskGene * (1000 - genes.risk)) / 1000);
  const farmers = Math.floor((labor * farmShare) / 1000);
  const perDay = Math.floor((Math.floor(Math.floor((farmers * m.yieldPerWorker) / 1000) * (1000 + Math.floor((m.automationBoost * genes.automation) / 1000))) / 1000) * weather / 1000);
  const grown = perDay * DAYS_PER_MONTH;
  const need = people * dailyNeed.food * DAYS_PER_MONTH;
  const eaten = Math.min(state.food + grown, need);
  const food = state.food + grown - eaten;
  const foodCover = share(eaten, need);
  const waterCover = share(state.waterGot, people * dailyNeed.water * DAYS_PER_MONTH);
  const services = m.servicesBase + Math.floor(((1000 - m.servicesBase) * genes.services) / 1000);
  const happiness = people === 0 ? 0 : Math.floor((foodCover + waterCover + services) / 3);
  const leaves = people > 0 && (foodCover < m.leaveBelow || waterCover < m.leaveBelow);
  const born = !leaves && people > 0 && happiness >= m.birthHappiness && food >= need * m.birthStoreMonths && people < m.peopleCap;
  const next: RivalState = {
    people: people + (born ? 1 : 0) - (leaves ? 1 : 0),
    food,
    wealth: state.wealth + Math.floor((people * m.tradeRate * genes.trade) / 1000),
    knowledge: state.knowledge + Math.floor((people * m.researchRate * genes.research) / 1000),
    happiness,
    environment: aquiferShare,
    waterGot: 0,
    genes,
  };
  return { next, grown };
}

/**
 * Its choice at a review: it conserves when its cooperation gene and its trust of you average at least one half, and
 * whatever it thinks of you while the aquifer is below half its conservation gene.
 */
export const rivalChoice = (genes: Genes, view: PublicView): WaterChoice =>
  (genes.cooperation + view.trust.theirs) / 2 >= 500 || view.aquiferShare < genes.conservation / 2 ? 'conserve' : 'extract';

/** Month close: the rival lives its month, then asks the aquifer for its people's need until the next. */
export function advanceRival(world: World): void {
  const rival = world.rival;
  if (!rival) return;
  rival.state = stepRival(rival.state, publicView(world));
  rival.waterRequest = multiply(dailyNeed.water, rival.state.people);
}

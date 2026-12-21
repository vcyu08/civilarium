import { units } from '@civilarium/contracts';
import type { BuildingType, Good, Milliunits, Trade } from '@civilarium/contracts';

export interface Recipe {
  readonly commodity: Good;
  /** Output of one day at full staffing on neutral ground. */
  readonly quantity: Milliunits;
  /** Workers at full staffing. */
  readonly jobs: number;
  /** M14: the skill its workers use. */
  readonly trade: Trade;
  /** M02's labor exponent. Without one, the recipe is flat: all of its output with a full crew, none otherwise. */
  readonly laborExponent?: number;
  /** Share of output left in the dry season, in thousandths. Absent when the dry season has no effect. */
  readonly dryYield?: number;
}

/** GDD section 05: the dry season, both days included. */
export const drySeason = { firstDay: 361, lastDay: 450, warningDay: 331 } as const;

/** Jobs and daily output from GDD section 03. PHASE-3: M02 replaces these fixed recipes. */
export const recipes = {
  // PHASE-3: M02 adds the river frontage bonus.
  farm: { commodity: 'food', quantity: units(24), jobs: 4, trade: 'farming', laborExponent: 0.55, dryYield: 600 },
  // PHASE-5: the fish stock limits this.
  dock: { commodity: 'food', quantity: units(15), jobs: 3, trade: 'fishing' },
  well: { commodity: 'water', quantity: units(32), jobs: 1, trade: 'water' },
  // PHASE-5: adjacent forest stock and the reserve limit this.
  lumberCamp: { commodity: 'wood', quantity: units(4), jobs: 2, trade: 'forestry' },
  // PHASE-5: the seam is finite.
  quarry: { commodity: 'stone', quantity: units(3), jobs: 2, trade: 'quarrying' },
} as const satisfies Partial<Record<BuildingType, Recipe>>;

export const recipeOf = (type: BuildingType): Recipe | undefined =>
  (recipes as Partial<Record<BuildingType, Recipe>>)[type];

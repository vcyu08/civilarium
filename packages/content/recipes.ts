import { units } from '@civilarium/contracts';
import type { BuildingType, Good, Milliunits, Trade } from '@civilarium/contracts';

export interface Exponents {
  readonly capital: number;
  readonly labor: number;
  readonly resource: number;
  readonly energy: number;
}

/** Phase 3 decision 1: labor only, so a full crew at full ramp and skill 1.0 makes the GDD's output. */
const LABOR_ONLY: Exponents = { capital: 0, labor: 1, resource: 0, energy: 0 };

export interface Recipe {
  readonly commodity: Good;
  /** Output of one day at full staffing on neutral ground. */
  readonly quantity: Milliunits;
  /** Workers at full staffing. */
  readonly jobs: number;
  /** M14: the skill its workers use. */
  readonly trade: Trade;
  /** M02's α, β, γ and δ: the exponents of capital, labor, resource and energy. A zero exponent is skipped. */
  readonly exponents: Exponents;
  /** Terrain's share of A, in thousandths, for a farm with river frontage (GDD section 03). */
  readonly riverBonus?: number;
  /** Share of output left in the dry season, in thousandths. Absent when the dry season has no effect. */
  readonly dryYield?: number;
}

/** GDD section 05: the dry season, both days included. */
export const drySeason = { firstDay: 361, lastDay: 450, warningDay: 331 } as const;

/**
 * M02 reference cases (TDD section 05): Y₀ is the output and L₀ the jobs, from GDD section 03. The farm's and the
 * quarry's exponents are the TDD's; the rest are Phase 3 decision 1. PHASE-5: C, R for fish and forest, and E stay
 * at their reference values (decision 2 and 3).
 */
export const recipes = {
  farm: {
    commodity: 'food', quantity: units(24), jobs: 4, trade: 'farming',
    exponents: { capital: 0.1, labor: 0.55, resource: 0.35, energy: 0 }, dryYield: 600, riverBonus: 250,
  },
  // PHASE-5: the fish stock limits this.
  dock: { commodity: 'food', quantity: units(15), jobs: 3, trade: 'fishing', exponents: LABOR_ONLY },
  well: { commodity: 'water', quantity: units(32), jobs: 1, trade: 'water', exponents: LABOR_ONLY },
  // PHASE-5: adjacent forest stock and the reserve limit this.
  lumberCamp: { commodity: 'wood', quantity: units(4), jobs: 2, trade: 'forestry', exponents: LABOR_ONLY },
  quarry: {
    commodity: 'stone', quantity: units(3), jobs: 2, trade: 'quarrying', exponents: { capital: 0.3, labor: 0.3, resource: 0.4, energy: 0 },
  },
} as const satisfies Partial<Record<BuildingType, Recipe>>;

export const recipeOf = (type: BuildingType): Recipe | undefined =>
  (recipes as Partial<Record<BuildingType, Recipe>>)[type];

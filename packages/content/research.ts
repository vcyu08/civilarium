import { units } from '@civilarium/contracts';
import type { Era, Milliunits, ResearchId } from '@civilarium/contracts';

// GDD section 04: research. Knowledge is spent once, when a project completes.

export interface Project {
  readonly era: Era;
  readonly requires: readonly ResearchId[];
  readonly cost: Milliunits;
}

const p = (era: Era, cost: number, ...requires: ResearchId[]): Project => ({ era, requires, cost: units(cost) });

export const RESEARCH: Readonly<Record<ResearchId, Project>> = {
  tools: p('dawn', 12), pottery: p('dawn', 15), nets: p('dawn', 15), cisterns: p('dawn', 20), writing: p('dawn', 25, 'tools'),
  roads: p('settlement', 35, 'tools'), irrigation: p('settlement', 40, 'cisterns'), currency: p('settlement', 40, 'writing'),
  forestry: p('settlement', 35, 'pottery'), sanitation: p('settlement', 45, 'cisterns'),
  ledgers: p('antiquity', 70, 'currency'), academy: p('antiquity', 80, 'writing'), cropRotation: p('antiquity', 80, 'irrigation'),
  guilds: p('antiquity', 85, 'roads', 'currency'), archives: p('antiquity', 90, 'academy'),
};

export const ERAS: readonly Era[] = ['dawn', 'settlement', 'antiquity'];

/** An era opens after this many discoveries in the one before it. Cross-era prerequisites still apply. */
export const ERA_OPENS_AFTER = 3;

/** Where knowledge comes from (GDD sections 03 and 04; M14). Daily rates are at full staffing. */
export const KNOWLEDGE = { hallPerDay: units(0.25), schoolPerDay: units(2), perGraduation: units(5) } as const;

/**
 * What each discovery changes (GDD section 04), apart from the buildings it unlocks. Bonuses are thousandths of M02's
 * A and add to terrain's, as the TDD's farm formula adds river and irrigation. Ledgers and Archives act through
 * policies and later phases (Phase 3 decision 9).
 */
export const EFFECTS = {
  /** Tools: 10% faster quarry output. */
  toolsQuarryBonus: 100,
  /** Nets: dock yield +20%. */
  netsDockBonus: 200,
  /** Cisterns: water storage +240. */
  cisternsWater: units(240),
  /** Roads: paved edges halve travel cost, and every path is paved (decision 8). */
  pavedMinutes: 5,
  /** Irrigation: +25% base farm yield for 4 water daily, only from water beyond the day's need (TDD section 05). */
  irrigationBonus: 250,
  irrigationWater: units(4),
  /** Academy: school knowledge +50%, in thousandths of the base rate. */
  academySchool: 1500,
  /** Forestry: forest regrowth +20%, in thousandths of a (GDD section 04; Phase 5 Task 3). */
  forestryRegrowth: 1200,
  /** Crop rotation: the dry-season penalty falls from 40% to 20%, so farms keep 0.8. */
  cropRotationDryYield: 800,
} as const;

/**
 * M03 (TDD section 05): households buy food from the hall at a posted price that starts at 0.6 coin, in
 * ten-thousandths of a coin a unit, and moves by λ = 0.12 a day within 0.1 and 10 times the start. ε is 0.001 unit.
 * Water is free, approved as it stood (Phase 9 Task 10); no document gives it a price. The market fee is a
 * fixed 5% until the fee policy arrives in Phase 4 (decision 5).
 */
export const MARKET = { startingPrice: 6000, lambda: 0.12, epsilon: 1, floor: 600, ceiling: 60_000 } as const;

/** GDD section 05: the policies' choices and where they start. */
export const POLICY_CHOICES = {
  foodReserve: [0, 15, 30], ration: [80, 100], immigration: [0, 1], tuitionGrant: [0, 5], marketFee: [0, 5], incomeTax: [0, 10, 20],
  forestFloor: [0, 20, 40], extractionPermits: [1, 2],
} as const;
/**
 * GDD section 04 gives the reserve, ration, floor and immigration starts. The fee starts at 5%, as Phase 3's constant
 * did; grants and tax at 0. No document starts the permits, so 2, which restricts nothing; approved as it stood (Phase 9 Task 10).
 */
export const POLICY_DEFAULTS = {
  foodReserveDays: 15, rationPercent: 100, immigration: 1, tuitionGrant: 0, marketFeePercent: 5, incomeTaxPercent: 0,
  forestFloorPercent: 20, extractionPermits: 2,
} as const;
/** Which field of the world's policy each control sets, and the discovery it waits for (GDD section 04). */
export const POLICY_FIELDS = {
  foodReserve: { field: 'foodReserveDays', needs: null },
  ration: { field: 'rationPercent', needs: null },
  forestFloor: { field: 'forestFloorPercent', needs: null },
  immigration: { field: 'immigration', needs: null },
  tuitionGrant: { field: 'tuitionGrant', needs: 'currency' },
  marketFee: { field: 'marketFeePercent', needs: 'currency' },
  incomeTax: { field: 'incomeTaxPercent', needs: 'currency' },
  extractionPermits: { field: 'extractionPermits', needs: 'forestry' },
} as const;
/** The income tax band Ledgers opens (GDD section 03). */
export const LEDGERS_TAX_BAND = 20;

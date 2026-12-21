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
 * A and add to terrain's, as the TDD's farm formula adds river and irrigation. Forestry, Ledgers and Archives act on
 * systems of later phases and change nothing yet (Phase 3 decision 9).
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
  /** Crop rotation: the dry-season penalty falls from 40% to 20%, so farms keep 0.8. */
  cropRotationDryYield: 800,
} as const;

/**
 * Currency (GDD section 05; TDD M03 and the island budget): households buy food from the hall at the market price,
 * starting at 0.6 coin a unit, in hundredths of a coin per unit. Water stays free (Phase 3 decision 4: staples are
 * food here).
 */
export const MONEY = { foodPrice: 60 } as const;

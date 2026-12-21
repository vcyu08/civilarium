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

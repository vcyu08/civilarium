import type { Tick } from './time.ts';

/** GDD section 04: the fifteen research projects, in the table's order. */
export const RESEARCH_IDS = [
  'tools', 'pottery', 'nets', 'cisterns', 'writing',
  'roads', 'irrigation', 'currency', 'forestry', 'sanitation',
  'ledgers', 'academy', 'cropRotation', 'guilds', 'archives',
] as const;
export type ResearchId = (typeof RESEARCH_IDS)[number];

export type Era = 'dawn' | 'settlement' | 'antiquity';

/** A completed project and the tick it completed at. */
export interface Discovery {
  readonly project: ResearchId;
  readonly tick: Tick;
}

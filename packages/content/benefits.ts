import type { Benefit, BuildingType, Trade } from '@civilarium/contracts';

/** The jobs Phase 2 offers: the producing buildings, the hall's construction crew and the school's teachers. */
export type JobType = Extract<BuildingType, 'farm' | 'dock' | 'well' | 'lumberCamp' | 'quarry' | 'hall' | 'school'>;

const b = (security: number, income: number, learning: number, relationships: number, creativity: number): Record<Benefit, number> =>
  ({ security, income, learning, relationships, creativity });

/**
 * M09 benefits from 0 to 1000 for each job (Phase 2 decision 2; DRAFT for the designer's approval). Income is the
 * same everywhere until wages arrive with Currency (decision 3, PHASE-3). Studying and having no job are scored too.
 */
export const JOB_BENEFITS: Readonly<Record<JobType | 'study' | 'none', Record<Benefit, number>>> = {
  farm: b(800, 500, 200, 500, 200),
  dock: b(500, 500, 300, 400, 300),
  well: b(700, 500, 100, 300, 100),
  lumberCamp: b(500, 500, 300, 400, 300),
  quarry: b(500, 500, 200, 300, 200),
  hall: b(600, 500, 400, 600, 600),
  school: b(600, 500, 800, 600, 500),
  study: b(200, 500, 1000, 500, 600),
  none: b(0, 0, 0, 0, 0),
};

/** M09 in millionths of utility: 0.02 per edge walked to work, 0.08 for leaving a job, and noise within ±0.01. */
export const CHOICE = { travelPerEdge: 20_000, switchingCost: 80_000, noise: 10_000 } as const;

/** M14: the trade each job uses. */
export const JOB_TRADE: Readonly<Record<JobType, Trade>> = {
  farm: 'farming', dock: 'fishing', well: 'water', lumberCamp: 'forestry', quarry: 'quarrying', hall: 'building', school: 'teaching',
};

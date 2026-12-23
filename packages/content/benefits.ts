import type { Benefit, BuildingType, Trade } from '@civilarium/contracts';

/** The jobs: the producing buildings, the hall's construction crew, the school's teachers and Phase 3's staffed buildings. */
export type JobType = Extract<BuildingType, 'farm' | 'dock' | 'well' | 'lumberCamp' | 'quarry' | 'hall' | 'school' | 'market' | 'workshop' | 'clinic'>;

const b = (security: number, income: number, learning: number, relationships: number, creativity: number): Record<Benefit, number> =>
  ({ security, income, learning, relationships, creativity });

/**
 * M09 benefits from 0 to 1000 for each job (Phase 2 decision 2; approved by the designer). Income is the
 * table's 500 everywhere until Currency; after it, a job's income is its expected wage (Phase 3 decision 6, in sim-systems
 * jobs.ts). Studying and having no job are scored too.
 */
export const JOB_BENEFITS: Readonly<Record<JobType | 'study' | 'none', Record<Benefit, number>>> = {
  farm: b(800, 500, 200, 500, 200),
  dock: b(500, 500, 300, 400, 300),
  // Phase 5 revision R2 (designer's approval): equal to the farm, which was above it on every benefit, so no farmer
  // ever moved to an empty well and 84 of 300 swept islands ran dry.
  well: b(800, 500, 200, 500, 200),
  lumberCamp: b(500, 500, 300, 400, 300),
  quarry: b(500, 500, 200, 300, 200),
  hall: b(600, 500, 400, 600, 600),
  school: b(600, 500, 800, 600, 500),
  // Phase 3 Task 5's rows for the staffed buildings it adds, approved as it stood (Phase 9 Task 10).
  market: b(500, 500, 300, 800, 300),
  workshop: b(600, 500, 500, 300, 800),
  clinic: b(700, 500, 600, 700, 300),
  study: b(200, 500, 1000, 500, 600),
  none: b(0, 0, 0, 0, 0),
};

/** M09 in millionths of utility: 0.02 per edge walked to work, 0.08 for leaving a job, and noise within ±0.01. */
export const CHOICE = { travelPerEdge: 20_000, switchingCost: 80_000, noise: 10_000 } as const;

/**
 * M14: the trade each job uses. The market, workshop and clinic use none of the seven trades, so everyone works there
 * at average skill (Phase 3 Task 5; no new trades until the designer adds them).
 */
export const JOB_TRADE: Readonly<Record<JobType, Trade | null>> = {
  farm: 'farming', dock: 'fishing', well: 'water', lumberCamp: 'forestry', quarry: 'quarrying', hall: 'building', school: 'teaching',
  market: null, workshop: null, clinic: null,
};

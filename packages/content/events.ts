import type { IslandEvent } from '@civilarium/contracts';

/**
 * GDD section 05's conditional event pool. Phase 4 decision 7: every trigger is checked, but only the seven events that
 * touch Phase 4 systems fire; the rest are eligible and wait for Phase 5 (PHASE-5).
 */
export const EVENTS: Readonly<Record<IslandEvent, { readonly group: string; readonly firesNow: boolean }>> = {
  drought: { group: 'Water and land', firesNow: false },
  flood: { group: 'Water and land', firesNow: false },
  richSoil: { group: 'Water and land', firesNow: false },
  lowFish: { group: 'Resource pressure', firesNow: false },
  bareHillside: { group: 'Resource pressure', firesNow: false },
  forestRenewal: { group: 'Resource pressure', firesNow: false },
  housingPetition: { group: 'People', firesNow: true },
  skilledFamily: { group: 'People', firesNow: true },
  unmetWater: { group: 'People', firesNow: false },
  giftedStudent: { group: 'Discovery', firesNow: true },
  busyWorkshop: { group: 'Discovery', firesNow: false },
  tradingVisitor: { group: 'Discovery', firesNow: true },
  hearing: { group: 'Institutions', firesNow: true },
  feast: { group: 'Institutions', firesNow: true },
  extraPlace: { group: 'Institutions', firesNow: true },
};

/**
 * GDD section 05: one new event a month at most, each waiting 12 months after it fires, none during Aurel's dry-season
 * benchmark (days 331 to 450). The effects' numbers are the GDD's. DRAFT: no document gives a monthly chance, so one
 * eligible event fires each month, drawn by seed; the drought's yearly 0.15 is kept for Phase 5.
 */
export const EVENT_RULES = {
  cooldownDays: 360,
  benchmark: { from: 331, to: 450 },
  droughtDay: 330,
  visitor: { food: 10, coins: 5 },
  feast: { food: 20 },
  extraPlaceDays: 30,
  giftedDays: 30,
  skilledFamily: { adults: 2 },
} as const;

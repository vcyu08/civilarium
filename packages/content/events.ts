import type { IslandEvent } from '@civilarium/contracts';

/**
 * GDD section 05's conditional event pool. Phase 4 decision 7 built the seven offers the player answers; Phase 5 Task 6
 * adds the eight that happen to the island, which take effect when they fire (`answered: false`).
 */
export const EVENTS: Readonly<Record<IslandEvent, { readonly group: string; readonly firesNow: boolean; readonly answered: boolean }>> = {
  drought: { group: 'Water and land', firesNow: true, answered: false },
  flood: { group: 'Water and land', firesNow: true, answered: false },
  richSoil: { group: 'Water and land', firesNow: true, answered: false },
  lowFish: { group: 'Resource pressure', firesNow: true, answered: false },
  bareHillside: { group: 'Resource pressure', firesNow: true, answered: false },
  forestRenewal: { group: 'Resource pressure', firesNow: true, answered: false },
  housingPetition: { group: 'People', firesNow: true, answered: true },
  skilledFamily: { group: 'People', firesNow: true, answered: true },
  unmetWater: { group: 'People', firesNow: true, answered: false },
  giftedStudent: { group: 'Discovery', firesNow: true, answered: true },
  busyWorkshop: { group: 'Discovery', firesNow: true, answered: false },
  tradingVisitor: { group: 'Discovery', firesNow: true, answered: true },
  hearing: { group: 'Institutions', firesNow: true, answered: true },
  feast: { group: 'Institutions', firesNow: true, answered: true },
  extraPlace: { group: 'Institutions', firesNow: true, answered: true },
};

/**
 * GDD section 05: one new event a month at most, each waiting 12 months after it fires, none during Aurel's dry-season
 * benchmark (days 331 to 450). The effects' numbers are the GDD's. No document gives a monthly chance, so one
 * eligible event fires each month, drawn by seed; approved as it stood in Phase 9 Task 10. The drought is eligible only when its own yearly 0.15 draw passes.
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
  // Phase 5 decision 8: the effects' numbers are the GDD's; the drought's cut is drawn in whole percents.
  drought: { chance: 0.15, cutFrom: 20, cutTo: 50, days: 90 },
  flood: { days: 10 },
  richSoil: { permille: 1150, days: 30 },
  lowFish: { permille: 500, days: 30, below: 500 },
  bareHillside: { permille: 900, days: 60 },
  forestRenewal: { share: 10 },
  unmetWater: { factor: 2, days: 30 },
  busyWorkshop: { wood: 1000 },
} as const;

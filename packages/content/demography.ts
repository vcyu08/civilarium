/**
 * M01 per year: the growth rate r, the baseline death hazard d, and the parent ages approved for Phase 2 Task 6.
 * PHASE-2: M01's age and unmet-need effects on deaths, and its shortage mortality at K = 0, wait for numbers;
 * until then everyone has the baseline hazard. F and W are averaged over `supplyDays`.
 */
export const DEMOGRAPHY = { growthRate: 0.04, baseDeathHazard: 0.015, parentAges: { youngest: 16, oldest: 45 }, supplyDays: 30 } as const;

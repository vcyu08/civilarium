/**
 * Phase 4 decision 5 (TDD section 06): trust starts at 0.5 and each month moves `rate` (thousandths) of the way toward
 * 0.5 × staple coverage + 0.3 × service access + 0.2 × paid wage share, unavailable terms left out and the rest
 * reweighted. A warning follows `warnMonths` months below `warnBelow`. All in thousandths.
 */
export const TRUST = {
  start: 500, rate: 100, weights: { coverage: 500, service: 300, wages: 200 }, warnBelow: 350, warnMonths: 3,
} as const;

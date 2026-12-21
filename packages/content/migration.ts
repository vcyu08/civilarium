/**
 * M13. A household of one adult and one child arrives at month close when one house has two free beds, the hall
 * holds `foodDays` of food for the residents and no water went short in the last 30 days. Each household departs
 * with chance `perShortMonth` (ten-thousandths) per consecutive month whose lower staple coverage was under
 * `coverageFloor` (thousandths), at most `cap`. PHASE-4: trust below 0.35 also counts, and immigration can be closed.
 */
export const MIGRATION = {
  household: { adults: 1, children: 1 }, foodDays: 30, coverageFloor: 900, perShortMonth: 500, cap: 3000,
} as const;

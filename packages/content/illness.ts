/**
 * M15 chances in ten-thousandths a month, so the four cases of water and food add up in whole numbers: 0.01,
 * doubled while water is short, plus 0.02 while food need is unmet. Illness lasts 10 days and ends in death with
 * chance 0.02. A clinic halves a covered resident's risk above the base 0.01.
 */
export const ILLNESS = { baseRisk: 100, waterShortFactor: 2, foodUnmetRisk: 200, days: 10, deathChance: 200 } as const;

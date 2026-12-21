/**
 * GDD section 05, three ways to finish: in Antiquity, hold one target for `holdDays` consecutive days. Counts are whole,
 * food days and shares in thousandths; coverage is rolling over 30 days.
 */
export const VICTORY_TARGETS = {
  holdDays: 360,
  prosperity: { residents: 35, foodDays: 30_000, employment: 800 },
  stewardship: { forestStock: 800, residents: 25, foodCoverage: 980 },
  learning: { discoveries: 12, graduates: 8, waterCoverage: 900 },
} as const;

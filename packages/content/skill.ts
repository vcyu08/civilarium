/**
 * M14 ramp, in thousandths: where a worker new to a facility starts, or a graduate of its trade, and how it rises
 * every 30 days to full.
 */
export const RAMP = { newcomer: 600, graduate: 800, step: 100, stepDays: 30, full: 1000 } as const;

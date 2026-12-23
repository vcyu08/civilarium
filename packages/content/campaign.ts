// Phase 9 (decisions 1 and 2): the tables only a campaign's later settlements use. They are kept out of the content
// index, like the rival's, so the island game's rules hash, and every island save, is as it was (sim-core rules.ts).

/** Approved as it stood (Phase 9 Task 10): clearing a ruin pays back this share of its building's materials, in thousandths, rounded down to whole units. */
export const RUINS = { salvagePermille: 500 } as const;

/** Decision 2: the discovery that keeps every discovery for the next settlement. Without it, none carry over. */
export const ARCHIVES = 'archives';

/** Walking costs 10 minutes per path edge (TDD M05). PHASE-3: the Roads project paves edges to 5. */
export const WALK_MINUTES = 10;

/** M05: a nine-hour day away from home, eight of them at work, so an hour's round trip costs nothing. */
export const workday = { awayMinutes: 540, workMinutes: 480 } as const;

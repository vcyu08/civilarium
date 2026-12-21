/** Walking costs 10 minutes per path edge (TDD M05); Roads paves them to 5 (content EFFECTS). */
export const WALK_MINUTES = 10;

/** M05: a nine-hour day away from home, eight of them at work, so an hour's round trip costs nothing. */
export const workday = { awayMinutes: 540, workMinutes: 480 } as const;

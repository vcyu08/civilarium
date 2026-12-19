import { safeInteger } from './integer.ts';

declare const time: unique symbol;

/** Quarter-days since the start of the run, from 0. */
export type Tick = number & { readonly [time]: 'tick' };
/** Calendar day, from 1, so the dry season is days 361 to 450 inclusive (GDD section 05). */
export type GameDay = number & { readonly [time]: 'day' };

/** TDD section 03: exactly four ticks per day. */
export const TICKS_PER_DAY = 4;
/** GDD section 02: twelve 30-day months make a year. */
export const DAYS_PER_MONTH = 30;

export const tick = (value: number): Tick => safeInteger(value, 'tick', 0) as Tick;
export const gameDay = (value: number): GameDay => safeInteger(value, 'day', 1) as GameDay;

export const dayOfTick = (at: Tick): GameDay => gameDay(Math.floor(at / TICKS_PER_DAY) + 1);
export const firstTickOfDay = (day: GameDay): Tick => tick((day - 1) * TICKS_PER_DAY);

import { TICKS_PER_DAY } from '@civilarium/contracts';

export const speeds = [1, 5, 20] as const;
/** Game days per real second. */
export type Speed = (typeof speeds)[number];

/** Limits catch-up work per frame (TDD section 03). At 20x a frame needs one or two ticks. */
export const MAX_TICKS_PER_PUMP = 16;

/** One tick, in milliseconds at 1x. */
const TICK_MS = 1000 / TICKS_PER_DAY;

/** Turns wall-clock time into whole ticks. It decides only when ticks run, so nothing here reaches the world. */
export class Pacer {
  #speed: Speed | null = null;
  #last = 0;
  #owed = 0;

  #count(now: number): void {
    if (this.#speed !== null) this.#owed += Math.max(0, now - this.#last) * this.#speed;
    this.#last = now;
  }

  /** Starts the clock or changes its speed. Time already passed still counts at the old speed. */
  setSpeed(speed: Speed, now: number): void {
    this.#count(now);
    this.#speed = speed;
  }

  pause(now: number): void {
    this.#count(now);
    this.#speed = null;
  }

  /** Forgets unused time as well, for a world that has been replaced. */
  reset(): void {
    this.#speed = null;
    this.#owed = 0;
  }

  /** Ticks to run now. The rest stay owed, so a stall slows the display but never skips a step. */
  take(now: number): number {
    this.#count(now);
    if (this.#speed === null) return 0;
    const ticks = Math.min(this.lag, MAX_TICKS_PER_PUMP);
    this.#owed -= ticks * TICK_MS;
    return ticks;
  }

  /** Whole ticks still owed. */
  get lag(): number {
    return Math.floor(this.#owed / TICK_MS);
  }
}

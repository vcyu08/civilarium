// Phase 5 Task 10, TDD section 10 "Client diagnostics": frame times, worker lag, save size and peak memory, logged
// locally. Collected only when the address asks for it (?profile), so a normal game does no extra work.

/** Frames longer than these miss 60 fps on a desktop and 30 fps on a touch device. */
const DESKTOP_FRAME_MS = 1000 / 60;
const TOUCH_FRAME_MS = 1000 / 30;
/** A frame counts as late only past a small allowance, as display timers jitter. */
const SLACK_MS = 2;

export interface ProfileSummary {
  readonly seconds: number;
  readonly frames: number;
  readonly fps: number;
  readonly frameMs: { readonly p50: number; readonly p95: number; readonly p99: number; readonly max: number };
  /** Frames that missed 60 fps and 30 fps. */
  readonly overBudget: { readonly desktop: number; readonly touch: number };
  /** Ticks the worker was behind the chosen speed, as each delta reported it. */
  readonly lagTicks: { readonly p95: number; readonly max: number; readonly packets: number };
  /** The page's peak JavaScript heap, where the browser reports it; null elsewhere. The worker's heap is not included. */
  readonly peakHeapBytes: number | null;
  /** The world's canonical bytes at the end, the size of a save before compression. */
  readonly saveBytes: number;
}

const at = (sorted: readonly number[], share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;

export class Profile {
  readonly #started: number;
  #last: number | null = null;
  readonly #frames: number[] = [];
  readonly #lags: number[] = [];
  #peak: number | null = null;

  constructor(now: number) {
    this.#started = now;
    this.#last = now;
  }

  frame(now: number): void {
    if (this.#last !== null) this.#frames.push(now - this.#last);
    this.#last = now;
  }

  packet(lag: number): void {
    this.#lags.push(lag);
  }

  memory(bytes: number): void {
    this.#peak = Math.max(this.#peak ?? 0, bytes);
  }

  summary(now: number, saveBytes: number): ProfileSummary {
    const frames = [...this.#frames].sort((a, b) => a - b);
    const lags = [...this.#lags].sort((a, b) => a - b);
    const seconds = (now - this.#started) / 1000;
    return {
      seconds,
      frames: frames.length,
      fps: seconds > 0 ? frames.length / seconds : 0,
      frameMs: { p50: at(frames, 0.5), p95: at(frames, 0.95), p99: at(frames, 0.99), max: frames.at(-1) ?? 0 },
      overBudget: {
        desktop: frames.filter((ms) => ms > DESKTOP_FRAME_MS + SLACK_MS).length,
        touch: frames.filter((ms) => ms > TOUCH_FRAME_MS + SLACK_MS).length,
      },
      lagTicks: { p95: at(lags, 0.95), max: lags.at(-1) ?? 0, packets: lags.length },
      peakHeapBytes: this.#peak,
      saveBytes,
    };
  }
}

export const profileWanted = (search: string): boolean => new URLSearchParams(search).has('profile');

/** The page's profile, when the address asked for one. */
export const activeProfile: Profile | null =
  typeof location !== 'undefined' && profileWanted(location.search) ? new Profile(performance.now()) : null;

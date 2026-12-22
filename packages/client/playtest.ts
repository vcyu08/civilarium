import { dayOfTick, firstTickOfDay, gameDay, TICKS_PER_DAY } from '@civilarium/contracts';
import type { WorldView } from '@civilarium/contracts';
import { dailySeries, DRY_SEASON } from '@civilarium/runtime/messages';

// Phase 6 Task 12 (decision 9, GDD section 08): the newcomer test. Opened with ?playtest, the game asks for consent
// first; with it, a session summary is kept on this device, and only the player can export it. Times here are the
// browser's own clock, read by the app and passed in; nothing in the simulation sees them.

export const isPlaytest = (search: string): boolean => new URLSearchParams(search).has('playtest');

/** Where the summary is kept on this device. */
export const SUMMARY_KEY = 'civilarium-playtest-summary';

const MINUTE = 60_000;

/** "Active minutes" (GDD acceptance table, the pace): each minute since consent in which the player gave any input. */
export function activeMinutes(inputs: readonly number[], start: number): number {
  return new Set(inputs.filter((at) => at >= start).map((at) => Math.floor((at - start) / MINUTE))).size;
}

export interface DroughtOutcome {
  readonly firstDay: number;
  readonly lastDay: number;
  /** Shortfalls over the dry season, in milliunits, and its food and water coverage in thousandths. */
  readonly missedFood: number;
  readonly missedWater: number;
  readonly foodCoverage: number;
  readonly waterCoverage: number;
  /** Residents at the close of the day before it and of its last day. */
  readonly residentsBefore: number;
  readonly residentsAfter: number;
}

/** The first drought (the dry season, GDD section 01) as the world recorded it, once its last day has closed. */
export function droughtOutcome(world: WorldView): DroughtOutcome | null {
  const { firstDay, lastDay } = DRY_SEASON;
  if (Math.floor(world.tick / TICKS_PER_DAY) < lastDay) return null;
  const from = firstTickOfDay(gameDay(firstDay));
  const to = firstTickOfDay(gameDay(lastDay + 1));
  const within = (at: number) => at >= from && at < to;
  const eaten = (commodity: 'food' | 'water') =>
    world.ledger.filter((e) => e.commodity === commodity && e.destination === 'external:consumed' && within(e.tick)).reduce((s, e) => s + e.quantity, 0);
  const missed = (commodity: 'food' | 'water') =>
    world.shortages.filter((s) => s.commodity === commodity && within(s.tick)).reduce((sum, s) => sum + s.quantity, 0);
  const coverage = (commodity: 'food' | 'water') => {
    const got = eaten(commodity);
    const lacked = missed(commodity);
    return got + lacked === 0 ? 1000 : Math.floor((got * 1000) / (got + lacked));
  };
  const series = dailySeries(world, firstDay - 1, lastDay);
  return {
    firstDay, lastDay, missedFood: missed('food'), missedWater: missed('water'), foodCoverage: coverage('food'), waterCoverage: coverage('water'),
    residentsBefore: series[0]?.population ?? 0, residentsAfter: series.at(-1)?.population ?? 0,
  };
}

export interface SessionSummary {
  readonly version: 1;
  /** How the player first gave input: the GDD splits the test between touch and mouse. */
  readonly device: 'touch' | 'mouse' | 'pen' | 'keyboard' | null;
  /** "Can players start?": seconds from consent to the first building accepted into the queue, and its game day. */
  readonly firstBuilding: { readonly seconds: number; readonly day: number } | null;
  /** "Do they understand the shortage?": what the first drought did, for the observer to ask about. */
  readonly firstDrought: DroughtOutcome | null;
  /** "Is replay meaningful?": branches the player moved to beyond the first, and bookmarks made. */
  readonly branchesTried: number;
  readonly bookmarks: number;
  /** "Is the pace right?" */
  readonly activeMinutes: number;
  readonly minutesSinceConsent: number;
}

/** Keeps the summary as play goes. Every time is in milliseconds on one clock, starting from consent. */
export class Recorder {
  readonly #start: number;
  readonly #inputs: number[] = [];
  readonly #branches = new Set<string>();
  #device: SessionSummary['device'] = null;
  #firstBuilding: SessionSummary['firstBuilding'] = null;
  #drought: DroughtOutcome | null = null;
  #bookmarks = 0;

  constructor(consentAt: number) { this.#start = consentAt; }

  input(at: number, kind: NonNullable<SessionSummary['device']>): void {
    this.#inputs.push(at);
    this.#device ??= kind;
  }

  world(world: WorldView, at: number): void {
    this.#branches.add(world.branchId);
    if (this.#firstBuilding === null && world.queue.some((p) => 'tileId' in p)) {
      this.#firstBuilding = { seconds: Math.round((at - this.#start) / 1000), day: dayOfTick(world.tick) };
    }
    this.#drought ??= droughtOutcome(world);
  }

  bookmark(): void { this.#bookmarks += 1; }

  summary(at: number): SessionSummary {
    return {
      version: 1, device: this.#device, firstBuilding: this.#firstBuilding, firstDrought: this.#drought,
      branchesTried: Math.max(0, this.#branches.size - 1), bookmarks: this.#bookmarks,
      activeMinutes: activeMinutes(this.#inputs, this.#start), minutesSinceConsent: Math.floor((at - this.#start) / MINUTE),
    };
  }
}

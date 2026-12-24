import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { WorldView } from '@civilarium/contracts';
import { HALL, population } from '@civilarium/runtime/messages';
import { deathReason, departureReason } from './reasons.ts';

// Civilarium 1.1 Task 3 (GDD section 05, "Failure leaves evidence"): what the screen shows once no one is left.

const YEAR = 360;
const QUARTERS = 4;

/** What the hall held at the close of a day, in milliunits. */
export interface StockPoint { readonly day: number; readonly food: number; readonly water: number }

export interface EmptiedReport {
  readonly day: number;
  /** The close of each quarter of the last year, oldest first; the last is now. */
  readonly stocks: readonly StockPoint[];
  /** The year's deaths and departures, oldest first, each with its reason. */
  readonly losses: readonly string[];
}

/**
 * The hall's food and water after each of `days`, read back from today's balance by undoing every later ledger entry,
 * so the stock the island started with needs no entry of its own. One pass over the ledger for each day.
 */
function hallAfter(world: WorldView, days: readonly number[]): StockPoint[] {
  const now = world.accounts[HALL];
  return days.map((day) => {
    const after = firstTickOfDay(gameDay(day + 1));
    let food = now?.food ?? 0;
    let water = now?.water ?? 0;
    for (const e of world.ledger) {
      if (e.tick < after || (e.commodity !== 'food' && e.commodity !== 'water')) continue;
      const net = (e.destination === HALL ? e.quantity : 0) - (e.source === HALL ? e.quantity : 0);
      if (e.commodity === 'food') food -= net; else water -= net;
    }
    return { day, food, water };
  });
}

/** The report, or null while anyone is still living on the island. */
export function emptiedReport(world: WorldView): EmptiedReport | null {
  if (population(world) > 0) return null;
  const day = dayOfTick(world.tick);
  const start = Math.max(1, day - YEAR);
  const days = Array.from({ length: QUARTERS + 1 }, (_, k) => Math.floor(start + ((day - start) * k) / QUARTERS));
  const nameOf = (id: number): string => world.citizens.find((c) => c.id === id)?.name ?? 'Someone';
  const losses = world.events
    .filter((e) => (e.kind === 'death' || e.kind === 'departure') && dayOfTick(e.tick) > day - YEAR)
    .map((e) => {
      const who = e.subjectIds.map(nameOf).join(' and ');
      const what = e.kind === 'death' ? `died${deathReason(e.measurements)}` : `left the island${departureReason(e.measurements)}`;
      return `Day ${dayOfTick(e.tick)}: ${who} ${what}.`;
    });
  return { day, stocks: hallAfter(world, days), losses };
}

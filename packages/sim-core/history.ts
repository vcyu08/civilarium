import { dayOfTick, firstTickOfDay, gameDay, TICKS_PER_DAY } from '@civilarium/contracts';
import type { CitizenId, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import { stockHistory } from './ecology.ts';

// Phase 6 Task 5 (decision 3): one branch's day-by-day record, rebuilt from its ledger and events, as the Phase 5
// stock history is. Nothing new is stored, so saves do not grow.

export interface DayPoint {
  /** The point is read at the close of this day. */
  readonly day: number;
  /** Rolling 30-day coverage in thousandths, as rollingCoverage reads it (GDD section 05). */
  readonly food: number;
  readonly water: number;
  /** Forest stock plus the hall's wood, in milliunits. */
  readonly timber: number;
  /** Residents living on the island. */
  readonly population: number;
  /** Knowledge produced so far, in milliunits: everything that entered from outside. */
  readonly knowledge: number;
}

const COVERAGE_DAYS = 30;
const add = (days: number[], day: number, quantity: number): void => { days[day] = (days[day] ?? 0) + quantity; };

/** The points from `fromDay` to `toDay`, capped at the last closed day. One pass over the ledger, events and shortages. */
export function dailySeries(world: WorldView, fromDay: number, toDay: number): DayPoint[] {
  const last = Math.min(toDay, Math.floor(world.tick / TICKS_PER_DAY));
  if (last < Math.max(1, fromDay)) return [];
  const end = firstTickOfDay(gameDay(last + 1));
  const perDay = () => new Array<number>(last + 1).fill(0);
  const eaten = { food: perDay(), water: perDay() };
  const missed = { food: perDay(), water: perDay() };
  const wood = perDay();
  const knowledge = perDay();
  for (const e of world.ledger) {
    if (e.tick >= end) break;
    const day = dayOfTick(e.tick);
    if ((e.commodity === 'food' || e.commodity === 'water') && e.destination === 'external:consumed') add(eaten[e.commodity], day, e.quantity);
    if (e.commodity === 'wood') add(wood, day, (e.destination === HALL ? e.quantity : 0) - (e.source === HALL ? e.quantity : 0));
    if (e.commodity === 'knowledge' && e.source.startsWith('external:')) add(knowledge, day, e.quantity);
  }
  for (const s of world.shortages) {
    if (s.tick < end && (s.commodity === 'food' || s.commodity === 'water')) add(missed[s.commodity], dayOfTick(s.tick), s.quantity);
  }
  // Who was on the island: founders from the start, the born and arrived from their event, until death or departure.
  const came = perDay();
  const went = perDay();
  const arrived = new Set<CitizenId>();
  for (const e of world.events) {
    if (e.tick >= end) continue;
    const day = dayOfTick(e.tick);
    const ids = e.kind === 'birth' || e.kind === 'death' ? e.subjectIds.slice(0, 1) : e.subjectIds;
    if (e.kind === 'birth' || e.kind === 'arrival') { for (const id of ids) arrived.add(id); add(came, day, ids.length); }
    if (e.kind === 'death' || e.kind === 'departure') add(went, day, ids.length);
  }
  const founders = world.citizens.filter((c) => !arrived.has(c.id)).length;
  const forest = new Map(stockHistory(world, 'forest', last).map((p) => [p.day, p.level]));

  const coverage = (commodity: 'food' | 'water', day: number): number => {
    let got = 0;
    let lacked = 0;
    for (let d = Math.max(1, day - COVERAGE_DAYS + 1); d <= day; d += 1) { got += eaten[commodity][d] ?? 0; lacked += missed[commodity][d] ?? 0; }
    return got + lacked === 0 ? 1000 : Math.floor((got * 1000) / (got + lacked));
  };
  const points: DayPoint[] = [];
  let hallWood = 0;
  let produced = 0;
  let living = founders;
  for (let day = 1; day <= last; day += 1) {
    hallWood += wood[day] ?? 0;
    produced += knowledge[day] ?? 0;
    living += (came[day] ?? 0) - (went[day] ?? 0);
    if (day < fromDay) continue;
    points.push({
      day, food: coverage('food', day), water: coverage('water', day), timber: (forest.get(day) ?? 0) + hallWood, population: living, knowledge: produced,
    });
  }
  return points;
}

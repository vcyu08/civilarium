import { dayOfTick, firstTickOfDay, gameDay, ISLAND_EVENTS, POLICY_KEYS, tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type {
  BuildingId, CitizenId, EventId, HouseholdId, IslandEvent, LifeEventKind, ResearchId, Tick, World, WorldView,
} from '@civilarium/contracts';
import { stockHistory } from '@civilarium/sim-core';
import { record } from './events.ts';

// Phase 4 Task 10, decisions 10 and 11 (GDD section 06, "a chronicle entry must have a record behind it"). The chronicle
// is a view over the records, never stored text: life-event facts, discoveries, and the first and last days of each
// run of staple shortage. The client turns each kind into one sentence.

export type ChronicleSystem = 'people' | 'work' | 'school' | 'research' | 'policy' | 'events' | 'victories' | 'supplies';
export type ChronicleKind = LifeEventKind | 'discovery' | 'shortage-began' | 'shortage-ended' | 'recovery';

/** Where an entry's record is kept. */
export type RecordRef =
  | { readonly kind: 'event'; readonly id: EventId }
  | { readonly kind: 'discovery'; readonly project: ResearchId; readonly tick: Tick }
  | { readonly kind: 'shortage'; readonly commodity: 'food' | 'water'; readonly tick: Tick };

export interface ChronicleEntry {
  readonly key: string;
  readonly tick: Tick;
  readonly day: number;
  readonly kind: ChronicleKind;
  readonly system: ChronicleSystem;
  readonly subjectIds: readonly CitizenId[];
  /** The households of its subjects, for filtering by family. */
  readonly householdIds: readonly HouseholdId[];
  readonly location: BuildingId | null;
  readonly measurements: Readonly<Record<string, number>>;
  readonly record: RecordRef;
}

const SYSTEMS: Readonly<Partial<Record<LifeEventKind, ChronicleSystem>>> = {
  'birth': 'people', 'death': 'people', 'arrival': 'people', 'departure': 'people',
  'job-change': 'work', 'graduation': 'school', 'policy': 'policy',
  'island-event': 'events', 'event-answer': 'events', 'victory': 'victories',
};

/** Dawn, before policies take effect: each change becomes a fact, numbered by `POLICY_KEYS`. */
export function recordPolicies(world: World): void {
  POLICY_KEYS.forEach((key, index) => {
    const value = world.pendingPolicy[key];
    if (value !== undefined && value !== world.policy[key]) record(world, 'policy', [], { measurements: { policy: index, value, was: world.policy[key] } });
  });
}

/** The days of each commodity's shortage runs: a run's first day, and its last once the next day was met. */
function shortageEntries(world: WorldView): ChronicleEntry[] {
  const today = dayOfTick(world.tick);
  return (['food', 'water'] as const).flatMap((commodity) => {
    const byDay = new Map<number, Tick[]>();
    for (const s of world.shortages) if (s.commodity === commodity) byDay.set(dayOfTick(s.tick), [...(byDay.get(dayOfTick(s.tick)) ?? []), s.tick]);
    return [...byDay.keys()].sort((a, b) => a - b).flatMap((d): ChronicleEntry[] => {
      const ticks = byDay.get(d) ?? [];
      const entry = (kind: 'shortage-began' | 'shortage-ended', at: Tick): ChronicleEntry => ({
        key: `shortage:${commodity}:${at}:${kind}`, tick: at, day: d, kind, system: 'supplies', subjectIds: [], householdIds: [], location: null,
        measurements: { [commodity]: 1 }, record: { kind: 'shortage', commodity, tick: at },
      });
      const first = ticks[0];
      const last = ticks.at(-1);
      return [
        ...(!byDay.has(d - 1) && first !== undefined ? [entry('shortage-began', first)] : []),
        ...(!byDay.has(d + 1) && d + 1 < today && last !== undefined ? [entry('shortage-ended', last)] : []),
      ];
    });
  });
}

/** The events that harm the island, whose recovery the chronicle follows (Phase 5 decision 5). */
const CRISES: ReadonlySet<IslandEvent> = new Set(['drought', 'flood', 'lowFish', 'bareHillside', 'unmetWater']);

/** Each closed day's eaten and missed of a staple, from the ledger and the shortages, in one pass. */
function dailyStaple(world: WorldView, commodity: 'food' | 'water'): Map<number, { eaten: number; missed: number }> {
  const days = new Map<number, { eaten: number; missed: number }>();
  const at = (day: number) => days.get(day) ?? { eaten: 0, missed: 0 };
  for (const e of world.ledger) {
    if (e.commodity !== commodity || e.destination !== 'external:consumed') continue;
    const d = dayOfTick(e.tick);
    days.set(d, { ...at(d), eaten: at(d).eaten + e.quantity });
  }
  for (const s of world.shortages) {
    if (s.commodity !== commodity) continue;
    const d = dayOfTick(s.tick);
    days.set(d, { ...at(d), missed: at(d).missed + s.quantity });
  }
  return days;
}

/** Rolling 30-day coverage ending on `day`, in thousandths, as rollingCoverage reads it: 1000 when nothing was needed. */
function coverageOn(days: Map<number, { eaten: number; missed: number }>, day: number): number {
  let eaten = 0;
  let missed = 0;
  for (let d = day - 29; d <= day; d += 1) {
    eaten += days.get(d)?.eaten ?? 0;
    missed += days.get(d)?.missed ?? 0;
  }
  return eaten + missed === 0 ? 1000 : Math.floor((eaten * 1000) / (eaten + missed));
}

/**
 * Phase 5 Task 8, decision 5: for each harmful event, the first day a staple's rolling coverage (and, after low fish,
 * the fish stock) is back to where it stood the day before the crisis began, having fallen below it. The entry's
 * record is the crisis's fact. A crisis whose reading never fell, or has not yet recovered, has no entry.
 */
function recoveries(world: WorldView): ChronicleEntry[] {
  const lastClosed = dayOfTick(world.tick) - 1;
  const staples = { food: dailyStaple(world, 'food'), water: dailyStaple(world, 'water') };
  const fish = new Map(stockHistory(world, 'fish', Number.MAX_SAFE_INTEGER).map((h) => [h.day, h.level]));
  return world.events.flatMap((fact): ChronicleEntry[] => {
    const event = fact.kind === 'island-event' ? ISLAND_EVENTS[fact.measurements['event'] ?? -1] : undefined;
    if (!event || !CRISES.has(event)) return [];
    const start: number = dayOfTick(fact.tick);
    const readings: { name: string; on: (day: number) => number | undefined }[] = [
      { name: 'food', on: (d) => coverageOn(staples.food, d) },
      { name: 'water', on: (d) => coverageOn(staples.water, d) },
      ...(event === 'lowFish' ? [{ name: 'fish', on: (d: number) => fish.get(d) }] : []),
    ];
    return readings.flatMap(({ name, on }): ChronicleEntry[] => {
      const before = on(start - 1);
      if (before === undefined) return [];
      let fell = false;
      for (let d = start; d <= lastClosed; d += 1) {
        const now = on(d);
        if (now === undefined) continue;
        if (now < before) fell = true;
        else if (fell) {
          const at = tick(firstTickOfDay(gameDay(d)) + TICKS_PER_DAY - 1);
          return [{
            key: `recovery:${fact.id}:${name}`, tick: at, day: d, kind: 'recovery', system: 'supplies', subjectIds: [], householdIds: [],
            location: fact.location, measurements: { [name]: 1, crisis: ISLAND_EVENTS.indexOf(event), days: d - start, level: now },
            record: { kind: 'event', id: fact.id },
          }];
        }
      }
      return [];
    });
  });
}

export interface ChronicleFilter {
  readonly system?: ChronicleSystem;
  readonly householdId?: HouseholdId;
}

/** Every entry, newest first, optionally only one system's or one family's. */
export function chronicle(world: WorldView, filter: ChronicleFilter = {}): ChronicleEntry[] {
  const households = new Map(world.citizens.map((c) => [c.id, c.householdId]));
  const familyOf = (ids: readonly CitizenId[]) => [...new Set(ids.flatMap((id) => { const h = households.get(id); return h === undefined ? [] : [h]; }))];
  const facts = world.events.flatMap((e): ChronicleEntry[] => {
    const base = SYSTEMS[e.kind];
    if (!base) return [];
    const system = e.kind === 'job-change' && e.measurements['study'] === 1 ? 'school' : base;
    return [{
      key: `event:${e.id}`, tick: e.tick, day: dayOfTick(e.tick), kind: e.kind, system, subjectIds: e.subjectIds,
      householdIds: familyOf(e.subjectIds), location: e.location, measurements: e.measurements, record: { kind: 'event', id: e.id },
    }];
  });
  const discoveries = world.discoveries.map((d): ChronicleEntry => ({
    key: `discovery:${d.project}`, tick: d.tick, day: dayOfTick(d.tick), kind: 'discovery', system: 'research', subjectIds: [], householdIds: [],
    location: null, measurements: {}, record: { kind: 'discovery', project: d.project, tick: d.tick },
  }));
  const order = (e: ChronicleEntry) => (e.record.kind === 'event' ? e.record.id : 0);
  return [...facts, ...discoveries, ...shortageEntries(world), ...recoveries(world)]
    .filter((e) => (filter.system === undefined || e.system === filter.system)
      && (filter.householdId === undefined || e.householdIds.includes(filter.householdId)))
    .sort((a, b) => b.tick - a.tick || order(b) - order(a));
}

/** Whether an entry's record is there to look at. */
export function recordExists(world: WorldView, ref: RecordRef): boolean {
  switch (ref.kind) {
    case 'event': return world.events.some((e) => e.id === ref.id);
    case 'discovery': return world.discoveries.some((d) => d.project === ref.project && d.tick === ref.tick);
    case 'shortage': return world.shortages.some((s) => s.commodity === ref.commodity && s.tick === ref.tick);
  }
}

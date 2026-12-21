import { dayOfTick, POLICY_KEYS } from '@civilarium/contracts';
import type {
  BuildingId, CitizenId, EventId, HouseholdId, LifeEventKind, ResearchId, Tick, World, WorldView,
} from '@civilarium/contracts';
import { record } from './events.ts';

// Phase 4 Task 10, decisions 10 and 11 (GDD section 06, "a chronicle entry must have a record behind it"). The chronicle
// is a view over the records, never stored text: life-event facts, discoveries, and the first and last days of each
// run of staple shortage. The client turns each kind into one sentence.

export type ChronicleSystem = 'people' | 'work' | 'school' | 'research' | 'policy' | 'events' | 'victories' | 'supplies';
export type ChronicleKind = LifeEventKind | 'discovery' | 'shortage-began' | 'shortage-ended';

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
  return [...facts, ...discoveries, ...shortageEntries(world)]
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

import { dayOfTick, firstTickOfDay, gameDay, TICKS_PER_DAY } from '@civilarium/contracts';
import type { CitizenId, Good, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import { gini, thousandths } from './distribution.ts';
import { stockHistory } from './ecology.ts';
import { dailySeries } from './history.ts';
import { WAGE_POOL } from './money.ts';

// Phase 7 Task 8 (decision 7; GDD section 06: the Laboratory shows "recorded population, economy, wealth, ecology,
// networks, stability and mobility"). Every series is rebuilt from the ledger, events, shortages and stock history the
// world already keeps: nothing new is stored. One point per closed 30-day month.

export const LAB_GROUPS = ['Population', 'Economy', 'Wealth', 'Ecology', 'Networks', 'Stability', 'Mobility'] as const;
export type LabGroup = (typeof LAB_GROUPS)[number];

export interface LabSeries {
  readonly key: string;
  readonly group: LabGroup;
  readonly name: string;
  /** The stored unit: people and counts as they are, goods in milliunits, coins in centicoins, shares in thousandths. */
  readonly unit: 'people' | 'count' | 'milliunits' | 'centicoins' | 'thousandths';
  /** A level is read at the month's close; a flow is the month's total. */
  readonly kind: 'level' | 'flow';
  /** By month from the first; null where there is no measure (a Gini with nothing held). */
  readonly values: readonly (number | null)[];
}

const MONTH = 30;
const GOODS: ReadonlySet<string> = new Set<Good>(['food', 'water', 'wood', 'stone']);

export function laboratorySeries(world: WorldView): { readonly months: number; readonly series: readonly LabSeries[] } {
  const closedDays = Math.floor(world.tick / TICKS_PER_DAY);
  const months = Math.floor(closedDays / MONTH);
  const monthOf = (at: number): number => Math.floor((dayOfTick(at as never) - 1) / MONTH);
  const end = firstTickOfDay(gameDay(months * MONTH + 1));
  const flow = () => new Array<number>(months).fill(0);
  const count = (array: number[], at: number, quantity: number) => {
    const m = monthOf(at);
    if (at < end && m < months) array[m] = (array[m] ?? 0) + quantity;
  };

  const flows = {
    births: flow(), deaths: flow(), arrivals: flow(), departures: flow(),
    foodProduced: flow(), foodEaten: flow(), woodGathered: flow(), wages: flow(),
    deliveries: flow(), foodMissed: flow(), waterMissed: flow(), islandEvents: flow(), jobChanges: flow(), mobility: flow(),
  };
  // Wallet balances and who was on the island, replayed to each month's close for M04's Gini (citizens' wallets only).
  const walletOf = new Map(world.citizens.map((c) => [c.walletId as string, c.id]));
  const balances = new Map<CitizenId, number>();
  const present = new Set<CitizenId>();
  const arrived = new Set<CitizenId>();
  for (const e of world.events) {
    if (e.kind === 'birth' || e.kind === 'arrival') for (const id of e.kind === 'birth' ? e.subjectIds.slice(0, 1) : e.subjectIds) arrived.add(id);
  }
  for (const c of world.citizens) if (!arrived.has(c.id)) present.add(c.id);
  const gini1000 = (): number | null => {
    const measure = gini([...present].sort((a, b) => a - b).map((id) => balances.get(id) ?? 0));
    return typeof measure === 'string' ? null : thousandths(measure);
  };
  const wallets: (number | null)[] = [];
  const held: number[] = [];

  // Walk ledger and events together, closing each month as its last tick passes.
  let li = 0;
  let ei = 0;
  for (let m = 0; m < months; m += 1) {
    const close = firstTickOfDay(gameDay((m + 1) * MONTH + 1));
    for (; li < world.ledger.length && (world.ledger[li]?.tick ?? close) < close; li += 1) {
      const e = world.ledger[li];
      if (!e) continue;
      if (e.commodity === 'food' && e.source.startsWith('external:') && e.destination.startsWith('store:')) count(flows.foodProduced, e.tick, e.quantity);
      if (e.commodity === 'food' && e.destination === 'external:consumed') count(flows.foodEaten, e.tick, e.quantity);
      if (e.commodity === 'wood' && e.source.startsWith('external:') && e.destination.startsWith('store:')) count(flows.woodGathered, e.tick, e.quantity);
      if (e.commodity === 'coins' && e.causeId === 'wages' && e.source === WAGE_POOL) count(flows.wages, e.tick, e.quantity);
      if (GOODS.has(e.commodity) && e.destination === HALL && e.source.startsWith('store:building:')) count(flows.deliveries, e.tick, e.quantity);
      if (e.commodity === 'coins') {
        const to = walletOf.get(e.destination);
        const from = walletOf.get(e.source);
        if (to !== undefined) balances.set(to, (balances.get(to) ?? 0) + e.quantity);
        if (from !== undefined) balances.set(from, (balances.get(from) ?? 0) - e.quantity);
      }
    }
    for (; ei < world.events.length && (world.events[ei]?.tick ?? close) < close; ei += 1) {
      const e = world.events[ei];
      if (!e) continue;
      const ids = e.kind === 'birth' || e.kind === 'death' ? e.subjectIds.slice(0, 1) : e.subjectIds;
      if (e.kind === 'birth') { count(flows.births, e.tick, 1); for (const id of ids) present.add(id); }
      if (e.kind === 'arrival') { count(flows.arrivals, e.tick, ids.length); for (const id of ids) present.add(id); }
      if (e.kind === 'death') { count(flows.deaths, e.tick, 1); for (const id of ids) present.delete(id); }
      if (e.kind === 'departure') { count(flows.departures, e.tick, ids.length); for (const id of ids) present.delete(id); }
      if (e.kind === 'island-event') count(flows.islandEvents, e.tick, 1);
      if (e.kind === 'job-change') count(flows.jobChanges, e.tick, 1);
      if (e.kind === 'mobility') count(flows.mobility, e.tick, 1);
    }
    wallets.push(gini1000());
    held.push([...present].reduce((sum, id) => sum + (balances.get(id) ?? 0), 0));
  }
  for (const s of world.shortages) {
    if (s.commodity === 'food') count(flows.foodMissed, s.tick, s.quantity);
    if (s.commodity === 'water') count(flows.waterMissed, s.tick, s.quantity);
  }
  const closes = Array.from({ length: months }, (_, m) => (m + 1) * MONTH);
  const daily = dailySeries(world, 1, months * MONTH);
  const levelAt = (history: readonly { readonly day: number; readonly level: number }[]) => {
    const byDay = new Map(history.map((p) => [p.day, p.level]));
    return closes.map((day) => byDay.get(day) ?? null);
  };

  const make = (group: LabGroup, key: string, name: string, unit: LabSeries['unit'], kind: LabSeries['kind'], values: readonly (number | null)[]): LabSeries =>
    ({ key, group, name, unit, kind, values });
  return {
    months,
    series: [
      make('Population', 'residents', 'Residents', 'people', 'level', closes.map((day) => daily[day - 1]?.population ?? null)),
      make('Population', 'births', 'Births', 'count', 'flow', flows.births),
      make('Population', 'deaths', 'Deaths', 'count', 'flow', flows.deaths),
      make('Population', 'arrivals', 'Arrivals', 'people', 'flow', flows.arrivals),
      make('Population', 'departures', 'Departures', 'people', 'flow', flows.departures),
      make('Economy', 'food-produced', 'Food produced', 'milliunits', 'flow', flows.foodProduced),
      make('Economy', 'food-eaten', 'Food eaten', 'milliunits', 'flow', flows.foodEaten),
      make('Economy', 'wood-gathered', 'Wood gathered', 'milliunits', 'flow', flows.woodGathered),
      make('Economy', 'wages', 'Wages paid', 'centicoins', 'flow', flows.wages),
      make('Wealth', 'wallets', 'Coins in wallets', 'centicoins', 'level', held),
      make('Wealth', 'gini', 'Gini of wallets', 'thousandths', 'level', wallets),
      make('Ecology', 'fish', 'Fish stock', 'milliunits', 'level', levelAt(stockHistory(world, 'fish', Number.MAX_SAFE_INTEGER))),
      make('Ecology', 'forest', 'Forest stock', 'milliunits', 'level', levelAt(stockHistory(world, 'forest', Number.MAX_SAFE_INTEGER))),
      make('Networks', 'deliveries', 'Goods delivered to the hall', 'milliunits', 'flow', flows.deliveries),
      make('Stability', 'food-missed', 'Food missed', 'milliunits', 'flow', flows.foodMissed),
      make('Stability', 'water-missed', 'Water missed', 'milliunits', 'flow', flows.waterMissed),
      make('Stability', 'island-events', 'Island events', 'count', 'flow', flows.islandEvents),
      make('Mobility', 'job-changes', 'Job changes', 'count', 'flow', flows.jobChanges),
      make('Mobility', 'mobility', 'Yearly mobility proposals', 'count', 'flow', flows.mobility),
    ],
  };
}

import { centicoins, DAYS_PER_MONTH, dayOfTick, milliunits } from '@civilarium/contracts';
import type { Good, StoreAccount, Tick, Transfer, World, WorldView } from '@civilarium/contracts';
import { balance, dailyNeed, drawKey, freeBeds, HALL, livingCitizens, MIGRATION, population, post, randomFraction, settleHousehold, streams } from '@civilarium/sim-core';

import { record } from './events.ts';

// M13 migration at month close. Phase 2 decision 8 leaves trust out, so only missed food and water make households
// leave. Coverage is measured for the whole village, because the hall shares out food and water to everyone alike.

export const DEPARTURE_DRAW = 0;
const PER = 10_000;
const STAPLES = ['food', 'water'] as const;
const GOODS: readonly Good[] = ['food', 'water', 'wood', 'stone'];

const inMonth = (at: Tick, lastDay: number): boolean => {
  const day = dayOfTick(at);
  return day > lastDay - DAYS_PER_MONTH && day <= lastDay;
};

/** Consumed and needed of one staple over the 30-day month ending on `lastDay`, in milliunits. */
function staple(world: WorldView, lastDay: number, commodity: 'food' | 'water'): { eaten: number; needed: number } {
  const eaten = world.ledger
    .filter((e) => e.causeId === 'daily-needs' && e.source === HALL && e.commodity === commodity && inMonth(e.tick, lastDay))
    .reduce((sum, e) => sum + e.quantity, 0);
  const missed = world.shortages.filter((s) => s.commodity === commodity && inMonth(s.tick, lastDay)).reduce((sum, s) => sum + s.quantity, 0);
  return { eaten, needed: eaten + missed };
}

/** The lower of food and water coverage over the month ending on `lastDay`: eaten over needed, 1 when nothing was needed. */
export function monthCoverage(world: WorldView, lastDay: number): number {
  return Math.min(...STAPLES.map((commodity) => {
    const { eaten, needed } = staple(world, lastDay, commodity);
    return needed === 0 ? 1 : eaten / needed;
  }));
}

/** Whether either staple's coverage fell under 90% that month, in whole numbers so 90% exactly is not short. */
const isShort = (world: WorldView, lastDay: number): boolean => STAPLES.some((commodity) => {
  const { eaten, needed } = staple(world, lastDay, commodity);
  return eaten * 1000 < needed * MIGRATION.coverageFloor;
});

/** Consecutive short months ending with the one that ends on `lastDay`, counted only as far as the cap needs. */
export function shortMonths(world: WorldView, lastDay: number): number {
  const enough = Math.ceil(MIGRATION.cap / MIGRATION.perShortMonth);
  let months = 0;
  for (let day = lastDay; day >= DAYS_PER_MONTH && months < enough && isShort(world, day); day -= DAYS_PER_MONTH) months++;
  return months;
}

/**
 * The months that count toward leaving: the run of short months, or the run of months with trust below 0.35 if
 * longer (Phase 4 decision 5). Trust keeps no history, only its current run, so the two runs are not merged.
 */
export const departureMonths = (world: WorldView): number =>
  Math.max(shortMonths(world, dayOfTick(world.tick)), world.lowTrustMonths);

/**
 * Civilarium 1.1 decision 2: why households leave now. The run of months short of food or water, which of the two fell
 * under 90% in the last of them (1 or 0), and the run of months with trust below 0.35.
 */
export function departureCause(world: WorldView): { staplesMonths: number; food: number; water: number; trustMonths: number } {
  const today = dayOfTick(world.tick);
  const staplesMonths = shortMonths(world, today);
  const under = (commodity: 'food' | 'water'): number => {
    if (staplesMonths === 0) return 0;
    const { eaten, needed } = staple(world, today, commodity);
    return eaten * 1000 < needed * MIGRATION.coverageFloor ? 1 : 0;
  };
  return { staplesMonths, food: under('food'), water: under('water'), trustMonths: world.lowTrustMonths };
}

/** A household's monthly chance to leave, in ten-thousandths: 0.05 per short month, capped at 0.30. */
export const departureChance = (months: number): number => Math.min(MIGRATION.cap, MIGRATION.perShortMonth * months);

/** A household leaves the island together. Its members take their coins and goods, posted to an outside sink. */
export function depart(world: World, householdId: number, months: number): void {
  const household = world.households.find((h) => h.id === householdId);
  if (!household) return;
  record(world, 'departure', household.memberIds, { location: household.dwellingId, measurements: { shortMonths: months, ...departureCause(world) } });
  const leaving = new Set<number>(household.memberIds);
  const accounts: StoreAccount[] = [...world.citizens.filter((c) => leaving.has(c.id)).map((c) => c.walletId), household.inventoryId];
  const transfers = accounts.flatMap((source): Transfer[] => {
    const destination = 'external:departures' as const;
    const money = balance(world, source, 'coins');
    const goods = GOODS.flatMap((commodity): Transfer[] => {
      const quantity = balance(world, source, commodity);
      return quantity > 0 ? [{ source, destination, commodity, quantity: milliunits(quantity) }] : [];
    });
    return [...(money > 0 ? [{ source, destination, commodity: 'coins' as const, quantity: centicoins(money) }] : []), ...goods];
  });
  if (transfers.length > 0) post(world, { causeId: 'departure', transfers });
  world.citizens = world.citizens.map((c) => (leaving.has(c.id)
    ? { ...c, status: 'departed', homeId: null, workplaceId: null, hiredDay: null, illnessUntil: null, path: [] }
    : c));
  world.households = world.households.map((h) => (h.id === householdId ? { ...h, memberIds: [], dwellingId: null } : h));
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => !leaving.has(m)) }));
}

/** Month close, after deaths: each household with living members draws once against this month's chance. */
export function resolveDepartures(world: World): void {
  const months = departureMonths(world);
  const chance = departureChance(months);
  if (chance === 0) return;
  const key = drawKey(world);
  const leaving = world.households
    .filter((h) => h.memberIds.length > 0 && randomFraction(key, streams.migration, world.tick, h.id, DEPARTURE_DRAW) < chance / PER)
    .map((h) => h.id);
  for (const householdId of leaving) depart(world, householdId, months);
}

export interface ArrivalConditions {
  readonly beds: boolean;
  readonly food: boolean;
  readonly water: boolean;
}

/** M13's three conditions, read at month close after births. */
export function arrivalConditions(world: WorldView): ArrivalConditions {
  const size = MIGRATION.household.adults + MIGRATION.household.children;
  const today = dayOfTick(world.tick);
  return {
    beds: world.buildings.some((b) => b.type === 'house' && freeBeds(world, b) >= size),
    food: balance(world, HALL, 'food') >= MIGRATION.foodDays * population(world) * dailyNeed.food,
    water: !world.shortages.some((s) => s.commodity === 'water' && inMonth(s.tick, today)),
  };
}

/** Month close, last: one household arrives when every condition holds. Returns whether it came. */
export function resolveArrival(world: World): boolean {
  const { beds, food, water } = arrivalConditions(world);
  const before = world.citizens.length;
  // Phase 4 Task 3: closed immigration stops arrivals (GDD section 04).
  if (world.policy.immigration === 0) return false;
  if (!beds || !food || !water || livingCitizens(world).length === 0 || !settleHousehold(world, MIGRATION.household)) return false;
  const newcomers = world.citizens.slice(before);
  record(world, 'arrival', newcomers.map((c) => c.id), { location: newcomers[0]?.homeId ?? null });
  return true;
}

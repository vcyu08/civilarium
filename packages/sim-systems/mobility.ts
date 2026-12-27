import { DAYS_PER_MONTH, dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Building, Citizen, World, WorldView } from '@civilarium/contracts';
import { drawKey, expectedWage, hasCurrency, isAdult, isSick, laborOf, livingCitizens, MOBILITY, RAMP, randomFraction, routeFromHome, seatsIn, streams } from '@civilarium/sim-core';
import { record } from './events.ts';
import { courseTrade, offer } from './jobs.ts';
import { studentPlaces } from './school.ts';

// M08 Markov mobility (TDD section 04; Phase 3 decision 7). Once a year, at each adult's birth month close, M08 draws
// one opportunity from their class row; M09 then decides whether they take it. Mobility starts with Currency.

/** Lower, middle and upper. */
export type MobilityClass = 0 | 1 | 2;
const CLASSES: readonly MobilityClass[] = [0, 1, 2];
const DAYS_PER_YEAR = 12 * DAYS_PER_MONTH;

/**
 * The proposal row for a class: upward entries times 1 + education/3, unavailable classes masked, then normalized.
 * Null when no class remains, so the citizen stays.
 */
export function proposalRow(from: MobilityClass, education: number, available: readonly boolean[]): number[] | null {
  const row = MOBILITY.rows[from];
  const weights = CLASSES.map((to) => (available[to] ? row[to] * (to > from ? 1 + education / 3 : 1) : 0));
  const sum = weights.reduce((s, w) => s + w, 0);
  return sum === 0 ? null : weights.map((w) => w / sum);
}

/** The class a fraction in [0, 1) lands on, along the row's running total. Masked classes are never drawn. */
export function drawClass(row: readonly number[], fraction: number): MobilityClass {
  let running = 0;
  let last: MobilityClass = 0;
  for (const to of CLASSES) {
    if ((row[to] ?? 0) === 0) continue;
    running += row[to] ?? 0;
    last = to;
    if (fraction < running) return to;
  }
  return last;
}

/** Class from trailing income against the median. With no median, everyone is middle. */
export function classOf(income: number, median: number): MobilityClass {
  if (median <= 0) return 1;
  if (income < MOBILITY.lowerBelow * median) return 0;
  return income > MOBILITY.upperAbove * median ? 2 : 1;
}

/** Wages paid to a citizen over the 360 days before now, read from the ledger. */
function trailingIncome(world: WorldView, citizen: Citizen): number {
  const since = world.tick - DAYS_PER_YEAR * TICKS_PER_DAY;
  return world.ledger.reduce((sum, e) => sum + (e.causeId === 'wages' && e.destination === citizen.walletId && e.tick > since ? e.quantity : 0), 0);
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? 0;
};

interface Opportunity {
  readonly kind: 'job' | 'study';
  readonly building: Building;
  readonly to: MobilityClass;
}

/**
 * What is open to a citizen: each reachable job with a place free, classed by a year of its expected wage, and each
 * school with a student place, one class up (no document classes training; approved as it stood (Phase 9 Task 10)).
 */
function opportunities(world: WorldView, citizen: Citizen, from: MobilityClass, typical: number): Opportunity[] {
  return world.buildings.flatMap((b): Opportunity[] => {
    if (b.id === citizen.workplaceId || !routeFromHome(world, citizen, b)) return [];
    const found: Opportunity[] = [];
    if (seatsIn(world, b) - b.assignedIds.length > 0) {
      const yearly = DAYS_PER_YEAR * expectedWage(world, laborOf(world, citizen, b, RAMP.newcomer));
      found.push({ kind: 'job', building: b, to: classOf(yearly, typical) });
    }
    const students = world.citizens.filter((c) => c.study?.schoolId === b.id).length;
    if (b.type === 'school' && students < studentPlaces(world, b.id) && courseTrade(citizen) !== null) {
      found.push({ kind: 'study', building: b, to: Math.min(2, from + 1) as MobilityClass });
    }
    return found;
  });
}

const monthOfYear = (day: number): number => ((Math.floor((day - 1) / DAYS_PER_MONTH) % 12) + 12) % 12;

/** Month close: this month's adults by birth month each get one draw, in ID order. */
export function yearlyMobility(world: World): void {
  if (!hasCurrency(world)) return;
  const today = dayOfTick(world.tick);
  const adults = livingCitizens(world).filter((c) => isAdult(c, today));
  const typical = median(adults.map((c) => trailingIncome(world, c)));
  const drawn = adults.filter((c) => monthOfYear(c.birthDay) === monthOfYear(today) && c.study === null && !isSick(c, world.tick)).map((c) => c.id);
  for (const id of drawn) {
    const citizen = world.citizens.find((c) => c.id === id);
    if (!citizen) continue;
    const from = classOf(trailingIncome(world, citizen), typical);
    const open = opportunities(world, citizen, from, typical);
    const row = proposalRow(from, citizen.education, CLASSES.map((to) => open.some((o) => o.to === to)));
    const key = drawKey(world);
    const to = row === null ? null : drawClass(row, randomFraction(key, streams.mobility, world.tick, id, 0));
    const choices = to === null ? [] : open.filter((o) => o.to === to);
    const pick = choices[Math.floor(randomFraction(key, streams.mobility, world.tick, id, 1) * choices.length)];
    const accepted = pick ? offer(world, citizen, pick.kind, pick.building) : false;
    record(world, 'mobility', [id], {
      location: pick?.building.id ?? null,
      measurements: { from, to: to ?? -1, accepted: accepted ? 1 : 0, study: pick?.kind === 'study' ? 1 : 0 },
    });
  }
}

/** Proposed and observed transitions, each from class to class, kept apart (TDD M08). */
export interface MobilityReport {
  readonly proposed: number[][];
  /** Proposals with nowhere to go: everyone stays. */
  readonly stayed: number;
  /** Class at one yearly draw against the class at the next, for the same citizen. */
  readonly observed: number[][];
}

export function mobilityReport(world: WorldView): MobilityReport {
  const proposed = CLASSES.map(() => CLASSES.map(() => 0));
  const observed = CLASSES.map(() => CLASSES.map(() => 0));
  const last = new Map<number, number>();
  let stayed = 0;
  for (const e of world.events.filter((x) => x.kind === 'mobility')) {
    const from = e.measurements['from'] ?? 1;
    const to = e.measurements['to'] ?? -1;
    if (to < 0) stayed += 1;
    else (proposed[from] as number[])[to] = ((proposed[from] as number[])[to] ?? 0) + 1;
    const subject = e.subjectIds[0] ?? 0;
    const before = last.get(subject);
    if (before !== undefined) (observed[before] as number[])[from] = ((observed[before] as number[])[from] ?? 0) + 1;
    last.set(subject, from);
  }
  return { proposed, stayed, observed };
}

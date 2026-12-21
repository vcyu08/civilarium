import { dayOfTick, DAYS_PER_MONTH, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { World, WorldView } from '@civilarium/contracts';
import { atWork, clinicCovered, hasCurrency, isAdult, livingCitizens, TRUST, WAGE_POOL } from '@civilarium/sim-core';
import { monthCoverage } from './migration.ts';

// Phase 4 Task 6, decision 5: trust (TDD section 06).

/** A term in thousandths, or null when it is unavailable and left out. */
export interface TrustInputs {
  readonly coverage: number;
  readonly service: number | null;
  readonly wages: number | null;
}

/** The weighted mean of the available terms, rounded down, in thousandths. */
export function trustTarget({ coverage, service, wages }: TrustInputs): number {
  const terms = [
    [coverage, TRUST.weights.coverage], [service, TRUST.weights.service], [wages, TRUST.weights.wages],
  ] as const;
  const used = terms.flatMap(([value, w]) => (value === null ? [] : [[value, w] as const]));
  const weight = used.reduce((s, [, w]) => s + w, 0);
  return Math.floor(used.reduce((s, [value, w]) => s + value * w, 0) / weight);
}

/** A tenth of the way toward the target, rounded to the nearest thousandth, halves away from the current value. */
export function nextTrust(trust: number, target: number): number {
  const gap = target - trust;
  const step = Math.floor((Math.abs(gap) * TRUST.rate + 500) / 1000);
  return trust + Math.sign(gap) * step;
}

/**
 * The month's three terms, read at month close.
 * - Coverage: the lower of food and water, eaten over needed this month.
 * - Service access: the share of residents a staffed clinic covers, everyone counting when a staffed school stands,
 *   since its places are open to all who may study. Unavailable while neither a clinic nor a school stands.
 * - Paid wage share: of adults not on a course, the share paid a wage this month. Unavailable before Currency.
 */
export function trustInputs(world: WorldView): TrustInputs {
  const today = dayOfTick(world.tick);
  const residents = livingCitizens(world);
  const coverage = Math.min(1000, Math.floor(monthCoverage(world, today) * 1000));
  const services = world.buildings.filter((b) => b.type === 'clinic' || b.type === 'school');
  const schoolOpen = services.some((b) => b.type === 'school' && atWork(world, b.id));
  const covered = clinicCovered(world);
  const service = services.length === 0 || residents.length === 0 ? null
    : Math.floor((residents.filter((c) => schoolOpen || covered.has(c.id)).length * 1000) / residents.length);
  const from = firstTickOfDay(gameDay(Math.max(1, today - DAYS_PER_MONTH + 1)));
  const paid = new Set(world.ledger.filter((e) => e.causeId === 'wages' && e.source === WAGE_POOL && e.tick >= from).map((e) => e.destination));
  const workforce = residents.filter((c) => isAdult(c, today) && c.study === null);
  const wages = !hasCurrency(world) || workforce.length === 0 ? null
    : Math.floor((workforce.filter((c) => paid.has(c.walletId)).length * 1000) / workforce.length);
  return { coverage, service, wages };
}

/** Month close, first, so the month's departures read it: trust moves, and the run below 0.35 grows or ends. */
export function updateTrust(world: World): void {
  world.trust = nextTrust(world.trust, trustTarget(trustInputs(world)));
  world.lowTrustMonths = world.trust < TRUST.warnBelow ? world.lowTrustMonths + 1 : 0;
}

/** The warning of TDD section 06: three months below 0.35. */
export const trustWarning = (world: WorldView): boolean => world.lowTrustMonths >= TRUST.warnMonths;

import { firstTickOfDay, gameDay, milliunits } from '@civilarium/contracts';
import type { HarvestShortfall } from '@civilarium/contracts';
import { auditLedger, balance, runUntil, stockAccount, villageRules } from '@civilarium/sim-core';
import { twoDocks } from './a09-ecology.ts';

// Phase 5 Task 2: docks on a short fish stock, for the harvest tests.

export interface Catch {
  /** Fish taken from the stock, by cause, sorted. */
  readonly taken: readonly (readonly [string, number])[];
  readonly shortfalls: readonly HarvestShortfall[];
  readonly fishLeft: number;
  readonly dockIds: readonly number[];
  readonly ledgerProblems: number;
}

/** Docks on a stock of `fish`, run to the dawn of `day`; with `reverse`, the buildings are listed backwards. */
export function dockCatch(fish: number, docks: number, day: number, reverse = false): Catch {
  const world = twoDocks(milliunits(fish), docks);
  if (reverse) world.buildings = [...world.buildings].reverse();
  runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules);
  return {
    taken: world.ledger.filter((e) => e.source === stockAccount('fish')).map((e) => [e.causeId, e.quantity] as const).sort(),
    shortfalls: world.harvestShortfalls,
    fishLeft: balance(world, stockAccount('fish'), 'food'),
    dockIds: world.buildings.filter((b) => b.type === 'dock').map((b) => b.id).sort((a, b) => a - b),
    ledgerProblems: auditLedger(world).length,
  };
}

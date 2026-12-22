import { firstTickOfDay, gameDay, milliunits } from '@civilarium/contracts';
import type { HarvestShortfall } from '@civilarium/contracts';
import { auditLedger, balance, fishOutlook, fishRequest, projectStock, runUntil, stockAccount, villageRules } from '@civilarium/sim-core';
import type { FishOutlook } from '@civilarium/sim-core';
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

/** Phase 5 Task 4: two docks from 800, projected and then simulated, day by day. */
export function dockProjection(days: number): { request: number; projected: readonly number[]; simulated: readonly number[]; outlook: FishOutlook } {
  const world = twoDocks(milliunits(800_000), 2);
  const request = fishRequest(world);
  const projected = projectStock(world, 'fish', request, days);
  const outlook = fishOutlook(world, request);
  const simulated: number[] = [];
  for (let day = 1; day <= days; day += 1) {
    runUntil(world, [], firstTickOfDay(gameDay(day + 1)), villageRules);
    simulated.push(balance(world, stockAccount('fish'), 'food'));
  }
  return { request, projected, simulated, outlook };
}

/** The request a second dock would add, asked of a world with one dock, as placing it would. */
export function secondDockRequest(): { before: number; after: number } {
  const world = twoDocks(milliunits(800_000), 1);
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const free = world.map.tiles.find((t) => !taken.has(t.id));
  if (!free) throw new Error('no free tile');
  return { before: fishRequest(world), after: fishRequest(world, { add: free.id }) };
}

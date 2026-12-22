import { dayOfTick, firstTickOfDay, gameDay, ISLAND_EVENTS } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { runUntil, villageRules } from '@civilarium/sim-core';
import { chronicle, record, recordExists } from '@civilarium/sim-systems';
import type { ChronicleEntry } from '@civilarium/sim-systems';
import { droughtStart } from './a02-drought.ts';

// Phase 5 Task 8: a scripted drought on A02's frozen dry-season start, for the recovery tests.

export interface Recovery {
  readonly entries: readonly ChronicleEntry[];
  readonly droughtFact: number;
  readonly lastShortageDay: number;
  readonly linked: boolean;
}

/** Day 361 on Aurel's frozen start, a 30% drought for 90 days as if it had fired, run to day `until`. */
export function droughtRecovery(until = 520): Recovery {
  const world: World = droughtStart();
  const fact = record(world, 'island-event', [], { measurements: { event: ISLAND_EVENTS.indexOf('drought'), cut: 30, days: 90 } });
  const today = dayOfTick(world.tick);
  world.effects = [{ event: 'drought', fromDay: today, untilDay: today + 89, buildingId: null, permille: 700 }];
  runUntil(world, [], firstTickOfDay(gameDay(until)), villageRules);
  const entries = chronicle(world).filter((e) => e.kind === 'recovery');
  return {
    entries, droughtFact: fact.id,
    lastShortageDay: Math.max(0, ...world.shortages.filter((s) => s.commodity === 'food').map((s) => dayOfTick(s.tick))),
    linked: entries.every((e) => recordExists(world, e.record)),
  };
}

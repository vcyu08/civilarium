import { firstTickOfDay, gameDay, ISLAND_EVENTS, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { auditLedger, runUntil, villageRules } from '@civilarium/sim-core';
import { islandEvents } from '@civilarium/sim-systems';
import { farBank } from './a06-terrain.ts';

// Phase 5 Task 9: a flood fired by day 30's month close on A06's island, through the same closeEdge path as A06.

export interface FloodRun {
  readonly firedDay: number;
  readonly closedDays: readonly number[];
  /** After each dawn from the flood on: far-farm deliveries so far, food waiting at the farm, the route, the graph. */
  readonly days: readonly { day: number; delivered: number; waiting: number; linked: boolean; version: number }[];
  readonly ledgerProblems: number;
}

/** The village's rules, with the island's events at the month close as citizenRules runs them. */
const withEvents = { ...villageRules, monthClose: (world: World) => { villageRules.monthClose?.(world); islandEvents(world); } };
const afterDawn = (world: World, day: number) => { runUntil(world, [], tick(firstTickOfDay(gameDay(day)) + 1), withEvents); };

export function floodRun(): FloodRun {
  const { world, farm, bridge, fromFarm, linked } = farBank();
  afterDawn(world, 30);
  // Only the flood may fire: every other event is cooling down.
  world.lastFired = Object.fromEntries(ISLAND_EVENTS.filter((e) => e !== 'flood').map((e) => [e, world.tick]));
  const firedDay = 30;
  const days: FloodRun['days'][number][] = [];
  const closedDays: number[] = [];
  for (let day = firedDay + 1; day <= firedDay + 13; day += 1) {
    afterDawn(world, day);
    if (world.edges.find((e) => e.id === bridge.id)?.disabledUntil !== null) closedDays.push(day);
    days.push({
      day, delivered: fromFarm(), waiting: world.accounts[`store:building:${farm}`]?.food ?? 0, linked: linked(), version: world.topologyVersion,
    });
  }
  return { firedDay, closedDays, days, ledgerProblems: auditLedger(world).length };
}

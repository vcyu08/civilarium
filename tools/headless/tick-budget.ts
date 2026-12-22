import { performance } from 'node:perf_hooks';
import { allocateId, firstTickOfDay, gameDay, milliunits, tick, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, TileId, Transfer, World } from '@civilarium/contracts';
import { advance, balance, createVillage, drawKey, fillJobs, HALL, population, post, publicView, runSearch, runUntil, settleHousehold } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 5 Task 10, TDD section 10: p95 tick below 6 ms and every tick below 12.5 ms at 20×. Headless ticks run as fast
// as they can, so the budget is the same at any speed. Run it alone: other work on the machine inflates the times.

export const BUDGET = { p95: 6, max: 12.5 } as const;

export interface TickTimes {
  readonly island: string;
  readonly ticks: number;
  readonly residents: { readonly start: number; readonly end: number };
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
  /** The slowest tick's day and quarter. */
  readonly slowest: { readonly day: number; readonly quarter: number };
  readonly within: boolean;
}

function put(world: World, type: BuildingType): void {
  const used = new Set(world.buildings.map((b) => b.tileId));
  const cell = world.map.tiles.find((t) => !used.has(t.id));
  if (!cell) return;
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  world.buildings.push({ id, type, tileId: cell.id as TileId, assignedIds: [], remainder: 0 });
}

/**
 * The top of the full-agent tier (TDD section 10): 45 more houses, 25 farms, 4 docks and 2 camps, and 70 households
 * settled at once, about 200 residents. Food and water are topped up from outside before each dawn, so the island
 * stays large enough to measure; the ledger still balances.
 */
export function crowdedIsland(): World {
  const world = createVillage('aurel');
  for (let i = 0; i < 45; i += 1) put(world, 'house');
  for (let i = 0; i < 25; i += 1) put(world, 'farm');
  for (let i = 0; i < 4; i += 1) put(world, 'dock');
  for (let i = 0; i < 2; i += 1) put(world, 'lumberCamp');
  for (let i = 0; i < 70; i += 1) settleHousehold(world, { adults: 3, children: 1 });
  fillJobs(world);
  return world;
}

function topUp(world: World): void {
  const transfers = (['food', 'water'] as const).flatMap((commodity): Transfer[] => {
    const short = units(2000) - balance(world, HALL, commodity);
    return short > 0 ? [{ source: 'external:relief' as const, destination: HALL, commodity, quantity: milliunits(short) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'relief', transfers });
}

const at = (sorted: readonly number[], share: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0;

/** Times every tick of `days` days. A first run of the same island warms the code up, as a long session would be. */
export function tickTimes(island: 'aurel' | 'crowded' | 'rival', days: number): TickTimes {
  // Phase 8 Task 10: a rival game, Aurel with the village upriver, its reviews and its strategy searches.
  const make = () => (island === 'aurel' ? createVillage('aurel') : island === 'rival' ? createVillage('aurel', { rival: true }) : crowdedIsland());
  const warm = make();
  while (warm.tick < firstTickOfDay(gameDay(31))) advance(warm, citizenRules);
  const world = make();
  const start = population(world);
  const end = firstTickOfDay(gameDay(days + 1));
  const times: number[] = [];
  let slowest = { day: 0, quarter: 0, ms: 0 };
  while (world.tick < end) {
    if (island === 'crowded' && world.tick % 4 === 0) topUp(world);
    const at = world.tick;
    const began = performance.now();
    advance(world, citizenRules);
    const ms = performance.now() - began;
    times.push(ms);
    if (ms > slowest.ms) slowest = { day: Math.floor(at / 4) + 1, quarter: at % 4, ms };
  }
  const sorted = [...times].sort((a, b) => a - b);
  const [p95, max] = [at(sorted, 0.95), sorted.at(-1) ?? 0];
  return {
    island, ticks: times.length, residents: { start, end: population(world) }, p50: at(sorted, 0.5), p95, max,
    slowest: { day: slowest.day, quarter: slowest.quarter }, within: p95 < BUDGET.p95 && max < BUDGET.max,
  };
}

/**
 * Phase 8 Task 10: "A review year's M12 search finishes in under a second." The whole year-5 search at once, timed
 * after one warm-up, though the game spreads it over 18 ticks.
 */
export function searchTime(): { readonly ms: number; readonly within: boolean } {
  const world = createVillage('aurel', { rival: true });
  runUntil(world, [], tick(firstTickOfDay(gameDay(1801)) - 1), citizenRules);
  const rival = world.rival;
  if (!rival) throw new Error('not a rival game');
  const go = () => runSearch(rival, publicView(world), drawKey(world), world.tick);
  go();
  const began = performance.now();
  go();
  const ms = performance.now() - began;
  return { ms, within: ms < 1000 };
}

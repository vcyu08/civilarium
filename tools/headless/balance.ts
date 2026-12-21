import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { PlaceBuilding, PlacePath, TileId, World } from '@civilarium/contracts';
import { addEdge, applyCommand, createVillage, GREYBOX_KNOWN, idleAdults, judge, knownFromStart, population, runUntil, tilePair } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 2 Task 14: the passive village over many seeds. Reported, not tuned: only Aurel has targets.

export interface PassiveReport {
  readonly seed: string;
  /** At the close of day 60, after that month's arrivals. */
  readonly residents: number;
  /** Adults with neither a job nor a course. */
  readonly seekers: number;
  /** Food unmet on days 361 to 450, in milliunits: a meal is 1,000. */
  readonly dryMissed: number;
}

const afterDay = (day: number) => firstTickOfDay(gameDay(day + 1));

export function passiveRun(seed: string): PassiveReport {
  const world = createVillage(seed);
  runUntil(world, [], afterDay(60), citizenRules);
  const residents = population(world);
  const seekers = idleAdults(world).length;
  runUntil(world, [], afterDay(450), citizenRules);
  const dryMissed = world.shortages
    .filter((s) => s.commodity === 'food' && dayOfTick(s.tick) >= 361 && dayOfTick(s.tick) <= 450)
    .reduce((sum, s) => sum + s.quantity, 0);
  return { seed, residents, seekers, dryMissed };
}

export interface SchoolReport {
  readonly seed: string;
  /** The day the school first stands, or null if it never could be placed or finished. */
  readonly schoolDay: number | null;
  /** Elara's choices from that day to day 450. */
  readonly elaraMoves: number;
  /** Days from the school standing to her first move, or null if she never moves. */
  readonly firstMoveAfter: number | null;
}

const schoolAt = (world: World, tileId: TileId): PlaceBuilding => ({
  type: 'PlaceBuilding', seq: world.lastSequence + 1, tick: world.tick, tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0, recipe: 'school',
});

/**
 * The player's two steps: a path from the village to the first free cell, in ID order, where a school could stand
 * once that path is finished. Returns the path command and the school's cell.
 */
function plan(world: World): { path: PlacePath; tileId: TileId } | null {
  const reached = [...new Set(world.edges.flatMap((e) => e.endpoints))].sort((a, b) => a - b);
  for (const from of reached) {
    for (const to of world.map.tiles[from - 1]?.neighbors ?? []) {
      if (to === null) continue;
      const path: PlacePath = { type: 'PlacePath', seq: world.lastSequence + 1, tick: world.tick, edge: [from, to], edgeRevision: 0 };
      if (!judge(world, path).ok) continue;
      const trial = structuredClone(world);
      addEdge(trial, tilePair(from, to));
      if (judge(trial, schoolAt(trial, to)).ok) return { path, tileId: to };
    }
  }
  return null;
}

/** Runs day by day until `done` holds, up to day 450. Returns the first day it holds at dawn, or null. */
function runTill(world: World, done: () => boolean): number | null {
  for (let day: number = dayOfTick(world.tick); day <= 450; day += 1) {
    if (done()) return day;
    runUntil(world, [], afterDay(day), citizenRules);
  }
  return done() ? 451 : null;
}

/**
 * The same village, but the player builds one path and a school on day 1 and then does nothing else. The island
 * starts with Writing known, the greybox opening, as Phase 2 measured it; Phase 3 Task 11 measures real openings.
 */
export function schoolRun(seed: string): SchoolReport {
  const world = createVillage(seed);
  knownFromStart(world, GREYBOX_KNOWN);
  const none = { seed, schoolDay: null, elaraMoves: 0, firstMoveAfter: null };
  const steps = plan(world);
  if (!steps || !applyCommand(world, steps.path, citizenRules).ok) return none;
  const [from, to] = steps.path.edge;
  if (runTill(world, () => world.edges.some((e) => e.endpoints.includes(from) && e.endpoints.includes(to))) === null) return none;
  if (!applyCommand(world, schoolAt(world, steps.tileId), citizenRules).ok) return none;
  const schoolDay = runTill(world, () => world.buildings.some((b) => b.type === 'school'));
  if (schoolDay === null) return none;
  runUntil(world, [], afterDay(450), citizenRules);
  const elara = world.citizens.find((c) => c.name === 'Elara');
  const moves = world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === elara?.id && dayOfTick(e.tick) >= schoolDay);
  const first = moves[0];
  return { seed, schoolDay, elaraMoves: moves.length, firstMoveAfter: first ? dayOfTick(first.tick) - schoolDay : null };
}

export const SEEDS: readonly string[] = ['aurel', ...Array.from({ length: 99 }, (_, i) => `balance-${i + 1}`)];

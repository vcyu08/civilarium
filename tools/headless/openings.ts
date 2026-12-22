import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { BuildableType, ResearchId, World } from '@civilarium/contracts';
import { createVillage, knownFromStart, population, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { OPENINGS, Player } from '@civilarium/lab';
import type { Opening, Script } from '@civilarium/lab';

export { OPENINGS };
export type { Opening, Script };

// Phase 3 Task 11: three openings over many seeds (TDD section 11 balance experiments). Reported, not tuned.

export interface OpeningReport {
  readonly seed: string;
  readonly opening: Opening;
  /** Food unmet on days 361 to 450, in milliunits. */
  readonly dryMissed: number;
  readonly residents: number;
  /** Water unmet over the whole run, in milliunits, and households that left: what empties an island that eats. */
  readonly waterMissed: number;
  readonly departures: number;
  /** The first day Elara goes to a school, to teach or to study, or null if she never does by day 450. */
  readonly elaraAtSchool: number | null;
  /** The first day she takes a teaching place there, or null. */
  readonly elaraTeaches: number | null;
  /** The day each building first stands, or null. */
  readonly built: Readonly<Partial<Record<BuildableType, number | null>>>;
}

/** Phase 4 Task 11: research to continue with once the opening's own is done, and a step at each dawn after the player's. */
export interface Extension {
  readonly then?: readonly ResearchId[];
  readonly dawn?: (world: World, day: number) => void;
}

/** Plays an opening to day 450 and returns the world, with the day each building first stood. */
export function playOpening(
  seed: string, opening: Opening, known: readonly ResearchId[] = [], extension: Extension = {},
): { world: World; stands: Partial<Record<BuildableType, number>> } {
  return playScript(seed, OPENINGS[opening], known, extension, 450);
}

/** Phase 5 Task 11: any script, to any day; `dusk` runs after each day closes. */
export function playScript(
  seed: string, script: Script, known: readonly ResearchId[], extension: Extension & { readonly dusk?: (world: World, day: number) => void },
  days: number,
): { world: World; stands: Partial<Record<BuildableType, number>> } {
  const world = createVillage(seed);
  knownFromStart(world, known);
  const player = new Player(script, extension.then);
  const stands: Partial<Record<BuildableType, number>> = {};
  for (let day = 1; day <= days; day += 1) {
    player.act(world);
    extension.dawn?.(world, day);
    runUntil(world, [], firstTickOfDay(gameDay(day + 1)), citizenRules);
    extension.dusk?.(world, day);
    for (const type of script.builds) if (stands[type] === undefined && world.buildings.some((b) => b.type === type)) stands[type] = day;
  }
  return { world, stands };
}

export function openingRun(seed: string, opening: Opening): OpeningReport {
  const { world, stands } = playOpening(seed, opening);
  const dryMissed = world.shortages
    .filter((s) => s.commodity === 'food' && dayOfTick(s.tick) >= 361 && dayOfTick(s.tick) <= 450)
    .reduce((sum, s) => sum + s.quantity, 0);
  const elara = world.citizens.find((c) => c.name === 'Elara');
  const schools = new Set(world.buildings.filter((b) => b.type === 'school').map((b) => b.id));
  const toSchool = world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === elara?.id && schools.has((e.measurements['to'] ?? 0) as never));
  const teaching = toSchool.find((e) => e.measurements['study'] === 0);
  const atSchool = toSchool[0];
  const built = Object.fromEntries(OPENINGS[opening].builds.map((type) => [type, stands[type] ?? null]));
  return { seed, opening, dryMissed, residents: population(world),
    waterMissed: world.shortages.filter((s) => s.commodity === 'water').reduce((sum, s) => sum + s.quantity, 0),
    departures: world.events.filter((e) => e.kind === 'departure').length,
    elaraAtSchool: atSchool ? dayOfTick(atSchool.tick) : null, elaraTeaches: teaching ? dayOfTick(teaching.tick) : null, built };
}

import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { BuildableType, Command, PlaceBuilding, ResearchId, TileId, TilePair, World } from '@civilarium/contracts';
import { applyCommand, createVillage, edgeModeAt, isDiscovered, judge, knownFromStart, population, runUntil, tilePair } from '@civilarium/sim-core';
import { facilities } from '@civilarium/content';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 3 Task 11: three openings over many seeds (TDD section 11 balance experiments). Reported, not tuned.

export type Opening = 'writing' | 'pottery' | 'dock';

/** What a script studies and builds, in order. A building waits for its discovery; research runs alongside. */
export interface Script { readonly research: readonly ResearchId[]; readonly builds: readonly BuildableType[] }

export const OPENINGS: Readonly<Record<Opening, Script>> = {
  writing: { research: ['tools', 'writing', 'pottery'], builds: ['school', 'granary'] },
  pottery: { research: ['pottery', 'tools', 'writing'], builds: ['granary', 'school'] },
  dock: { research: ['tools', 'writing', 'pottery'], builds: ['dock', 'school', 'granary'] },
};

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

const sequenced = (world: World, content: Record<string, unknown>): Command =>
  ({ ...content, seq: world.lastSequence + 1, tick: world.tick }) as Command;
const placing = (world: World, recipe: BuildableType, tileId: TileId): PlaceBuilding =>
  sequenced(world, { type: 'PlaceBuilding', recipe, tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0 }) as PlaceBuilding;

/** A cell where the building can go now, lowest ID first. */
const siteNow = (world: World, recipe: BuildableType): TileId | null =>
  world.map.tiles.find((t) => judge(world, placing(world, recipe, t.id)).ok)?.id ?? null;

/**
 * The shortest new path from the village, in edges, to a cell where the building could stand once it is built:
 * nearest cells first, lowest ID first among equals, tried on a light copy of the world with the edges added.
 * Placement is judged without its cost, since the hall may only need time to gather the wood.
 */
function pathFor(world: World, recipe: BuildableType): { edges: TilePair[]; tileId: TileId } | null {
  const reached = [...new Set(world.edges.flatMap((e) => e.endpoints))].sort((a, b) => a - b);
  const via = new Map<TileId, TilePair[]>(reached.map((t) => [t, []]));
  let layer = reached;
  for (let depth = 0; depth < 8 && layer.length > 0; depth += 1) {
    const next: TileId[] = [];
    for (const from of layer) {
      for (const to of [...(world.map.tiles[from - 1]?.neighbors ?? [])].sort((a, b) => (a ?? 0) - (b ?? 0))) {
        if (to === null || via.has(to)) continue;
        const pair = tilePair(from, to);
        if (!judge(world, sequenced(world, { type: 'PlacePath', edge: pair, edgeRevision: 0 })).ok) continue;
        const edges = [...(via.get(from) ?? []), pair];
        via.set(to, edges);
        next.push(to);
        const trial = {
          ...world, topologyVersion: world.topologyVersion + 1_000_000,
          edges: [...world.edges, ...edges.map((endpoints, i) => ({ id: -1 - i, endpoints, mode: edgeModeAt(world, endpoints), costMinutes: 10, disabledUntil: null }))],
        } as World;
        const verdict = judge(trial, placing(trial, recipe, to));
        if (verdict.ok || verdict.reason.startsWith('insufficient-')) return { edges, tileId: to };
      }
    }
    layer = next.sort((a, b) => a - b);
  }
  return null;
}

/** One player following an opening, deciding at each dawn. */
class Player {
  #research = 0;
  #build = 0;
  /** Edges still to queue, then the cell they lead to. */
  #plan: { pending: TilePair[]; readonly all: readonly TilePair[]; readonly tileId: TileId } | null = null;
  #placed = false;
  readonly #script: Script;
  readonly #then: readonly ResearchId[];

  constructor(script: Script, then: readonly ResearchId[] = []) { this.#script = script; this.#then = then; }

  act(world: World): void {
    const { builds } = this.#script;
    const research = [...this.#script.research, ...this.#then];
    while (this.#research < research.length && isDiscovered(world, research[this.#research] as ResearchId)) this.#research += 1;
    const next = research[this.#research];
    if (next !== undefined && world.research !== next) applyCommand(world, sequenced(world, { type: 'SetResearch', project: next }), citizenRules);
    const type = builds[this.#build];
    if (type === undefined) return;
    if (this.#placed) {
      if (world.buildings.some((b) => b.type === type)) { this.#build += 1; this.#placed = false; }
      return;
    }
    const technology = facilities[type].technology;
    if (technology !== undefined && !isDiscovered(world, technology)) return;
    const site = siteNow(world, type);
    if (site !== null) {
      if (applyCommand(world, placing(world, type, site), citizenRules).ok) { this.#placed = true; this.#plan = null; }
      return;
    }
    this.#plan ??= ((found) => (found ? { pending: [...found.edges], all: found.edges, tileId: found.tileId } : null))(pathFor(world, type));
    // Queue what the hall can pay for now; the rest waits for wood.
    while (this.#plan && this.#plan.pending.length > 0) {
      const [edge] = this.#plan.pending;
      if (!edge || !applyCommand(world, sequenced(world, { type: 'PlacePath', edge, edgeRevision: world.edgeRevisions[`${edge[0]}-${edge[1]}`] ?? 0 }), citizenRules).ok) break;
      this.#plan.pending.shift();
    }
  }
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

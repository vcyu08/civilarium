import type { BuildableType, Command, LoggedCommand, PlaceBuilding, ResearchId, TileId, TilePair, World } from '@civilarium/contracts';
import { applyCommand, edgeModeAt, facilities, isDiscovered, judge, tilePair } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

// Phase 3 Task 11's scripted player, moved here from tools/headless/openings.ts for Phase 7's plans of play (decision 2).
// The balance sweep and the openings report still use it, unchanged but for the recorder.

export type Opening = 'writing' | 'pottery' | 'dock';

/** What a script studies and builds, in order. A building waits for its discovery; research runs alongside. */
export interface Script { readonly research: readonly ResearchId[]; readonly builds: readonly BuildableType[] }

export const OPENINGS: Readonly<Record<Opening, Script>> = {
  writing: { research: ['tools', 'writing', 'pottery'], builds: ['school', 'granary'] },
  pottery: { research: ['pottery', 'tools', 'writing'], builds: ['granary', 'school'] },
  dock: { research: ['tools', 'writing', 'pottery'], builds: ['dock', 'school', 'granary'] },
};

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
export class Player {
  #research = 0;
  #build = 0;
  /** Edges still to queue, then the cell they lead to. */
  #plan: { pending: TilePair[]; readonly all: readonly TilePair[]; readonly tileId: TileId } | null = null;
  #placed = false;
  readonly #script: Script;
  readonly #then: readonly ResearchId[];
  readonly #record: ((entry: LoggedCommand<Command>) => void) | undefined;

  /** `record` hears every command issued, refused ones included, since a refusal still uses up its number. */
  constructor(script: Script, then: readonly ResearchId[] = [], record?: (entry: LoggedCommand<Command>) => void) {
    this.#script = script; this.#then = then; this.#record = record;
  }

  #issue(world: World, command: Command): boolean {
    this.#record?.({ tick: world.tick, command });
    return applyCommand(world, command, citizenRules).ok;
  }

  act(world: World): void {
    const { builds } = this.#script;
    const research = [...this.#script.research, ...this.#then];
    while (this.#research < research.length && isDiscovered(world, research[this.#research] as ResearchId)) this.#research += 1;
    const next = research[this.#research];
    if (next !== undefined && world.research !== next) this.#issue(world, sequenced(world, { type: 'SetResearch', project: next }));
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
      if (this.#issue(world, placing(world, type, site))) { this.#placed = true; this.#plan = null; }
      return;
    }
    this.#plan ??= ((found) => (found ? { pending: [...found.edges], all: found.edges, tileId: found.tileId } : null))(pathFor(world, type));
    // Queue what the hall can pay for now; the rest waits for wood.
    while (this.#plan && this.#plan.pending.length > 0) {
      const [edge] = this.#plan.pending;
      if (!edge || !this.#issue(world, sequenced(world, { type: 'PlacePath', edge, edgeRevision: world.edgeRevisions[`${edge[0]}-${edge[1]}`] ?? 0 }))) break;
      this.#plan.pending.shift();
    }
  }
}


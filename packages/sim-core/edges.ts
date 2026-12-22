import { allocateId } from '@civilarium/contracts';
import type { Edge, EdgeId, EdgeMode, Tick, TilePair, World, WorldView } from '@civilarium/contracts';
import { WALK_MINUTES } from '@civilarium/content';
import { pathMinutes } from './discoveries.ts';
import { pairKey } from './hex.ts';

/** An edge over the river needs a bridge (TDD M05). The player only picks the edge; the map decides which it is. */
export const edgeModeAt = (world: WorldView, pair: TilePair): EdgeMode =>
  world.map.river.some((r) => pairKey(r) === pairKey(pair)) ? 'bridge' : 'path';

/** Paths are paved once Roads is known (TDD M05); bridges keep the walking cost. */
const endpointsCost = (world: WorldView, pair: TilePair): number => (edgeModeAt(world, pair) === 'path' ? pathMinutes(world) : WALK_MINUTES);

/** Adds a built edge. Every change to the graph raises the topology version, which is what lets routes be cached. */
export function addEdge(world: World, endpoints: TilePair): void {
  const { id, cursor } = allocateId<EdgeId>(world.nextId);
  world.nextId = cursor;
  world.edges.push({ id, endpoints, mode: edgeModeAt(world, endpoints), costMinutes: endpointsCost(world, endpoints), disabledUntil: null });
  world.topologyVersion += 1;
}

/** A flood closes a bridge (GDD section 05, Phase 5 Task 9); A06 closes one by hand through the same path. */
export function closeEdge(world: World, edgeId: EdgeId, until: Tick): void {
  if (!world.edges.some((e) => e.id === edgeId)) throw new Error(`edge ${edgeId} does not exist`);
  world.edges = world.edges.map((e): Edge => (e.id === edgeId ? { ...e, disabledUntil: until } : e));
  world.topologyVersion += 1;
}

/** Dawn: expired closures end here and nowhere else, so every route changes at one graph revision (TDD section 03). */
export function reopenEdges(world: World): void {
  const expired = (edge: Edge) => edge.disabledUntil !== null && edge.disabledUntil <= world.tick;
  if (!world.edges.some(expired)) return;
  world.edges = world.edges.map((e): Edge => (expired(e) ? { ...e, disabledUntil: null } : e));
  world.topologyVersion += 1;
}

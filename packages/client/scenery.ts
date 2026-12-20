import type { Edge, Project, Tile, TileId, TilePair, WorldView } from '@civilarium/contracts';
import { centerOf, groundOf, pairKey, tileOf } from './layout.ts';
import type { Point } from './layout.ts';

/** Where one copy of a piece stands. */
export interface Placement extends Point {
  /** Radians from +x toward +z. */
  readonly turn: number;
  readonly size?: number;
  readonly tile?: TileId;
}

/** The style sheet's forest cell: offsets and sizes of its six trees. */
const grove = [[-0.42, -0.22, 1.1], [0.05, -0.45, 0.95], [0.46, -0.12, 1.15], [-0.1, 0.06, 1.25], [0.28, 0.42, 1], [-0.4, 0.36, 1.05]] as const;
const hillTrees = [[-0.3, -0.2, 0.9], [0.3, 0.2, 1.05]] as const;
const loneTree = [[0.4, 0.25, 1]] as const;
const PATH_CLEARANCE = 0.3;

export const standing = (tile: Tile, turn = 0): Placement => ({ ...centerOf(tile), y: groundOf(tile), turn, tile: tile.id });

/** Most pieces stand a little askew, so the village does not look stamped. */
export const askew = (tile: Tile): number => ((tile.id * 37) % 11 - 5) * 0.08;

/** Turns the dock's pier out to sea. */
export function seaward(tile: Tile): number {
  let [x, z] = [0, 0];
  tile.neighbors.forEach((neighbor, i) => {
    // Neighbors run clockwise from the east in steps of 60 degrees.
    if (neighbor === null) { x += Math.cos((i * Math.PI) / 3); z += Math.sin((i * Math.PI) / 3); }
  });
  return Math.atan2(z, x);
}

const isBuildingSite = (p: Project): p is Extract<Project, { tileId: TileId }> => 'tileId' in p;
export const plannedBuildings = (queue: readonly Project[]) => queue.filter(isBuildingSite);
export const plannedEdges = (queue: readonly Project[]) => queue.flatMap((p) => ('edge' in p ? [p] : []));

const sitesInUse = (world: WorldView): Set<TileId> =>
  new Set([...world.buildings.map((b) => b.tileId), ...plannedBuildings(world.queue).map((p) => p.tileId)]);

/** Trees stand on free cells, clear of any path across them. PHASE-5: the forest stock sets how many. */
export function trees(world: WorldView): Placement[] {
  const used = sitesInUse(world);
  const ways = new Map<TileId, { readonly x: number; readonly z: number }[]>();
  for (const [a, b] of [...world.edges.map((e: Edge) => e.endpoints), ...plannedEdges(world.queue).map((p) => p.edge)]) {
    for (const [from, to] of [[a, b], [b, a]] as const) {
      const [start, end] = [centerOf(tileOf(world, from)), centerOf(tileOf(world, to))];
      ways.set(from, [...(ways.get(from) ?? []), { x: (end.x - start.x) / 2, z: (end.z - start.z) / 2 }]);
    }
  }
  return world.map.tiles.flatMap((tile) => {
    if (used.has(tile.id)) return [];
    const spots = tile.terrain === 'forest' ? grove
      : tile.terrain === 'hills' && tile.id % 2 === 0 ? hillTrees
        : tile.terrain === 'grass' && tile.id % 5 === 0 ? loneTree : [];
    const center = centerOf(tile);
    return spots
      .filter(([x, z]) => (ways.get(tile.id) ?? []).every((way) => distanceToWay(x, z, way) > PATH_CLEARANCE))
      .map(([x, z, size]): Placement => ({ x: center.x + x, y: groundOf(tile), z: center.z + z, turn: x * 9 + tile.id, size, tile: tile.id }));
  });
}

function distanceToWay(x: number, z: number, way: { readonly x: number; readonly z: number }): number {
  const share = Math.max(0, Math.min(1, (x * way.x + z * way.z) / (way.x * way.x + way.z * way.z)));
  return Math.hypot(x - way.x * share, z - way.z * share);
}

export function boulderSites(world: WorldView): Placement[] {
  const used = sitesInUse(world);
  for (const id of world.edges.flatMap((e) => e.endpoints)) used.add(id);
  return world.map.tiles.filter((t) => t.terrain === 'rock' && !used.has(t.id)).map((t) => standing(t, t.id));
}

/** Bridges span the river between two cells, level with the higher bank. */
export function bridgeAt(world: WorldView, pair: TilePair): Placement {
  const [a, b] = [tileOf(world, pair[0]), tileOf(world, pair[1])];
  const [from, to] = [centerOf(a), centerOf(b)];
  return { x: (from.x + to.x) / 2, y: Math.max(groundOf(a), groundOf(b)), z: (from.z + to.z) / 2, turn: Math.atan2(to.z - from.z, to.x - from.x) };
}

export const crossesRiver = (world: WorldView, pair: TilePair): boolean => world.map.river.some((r) => pairKey(r) === pairKey(pair));

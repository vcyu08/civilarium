import type { Axial, TileId, Terrain, Tile, TilePair, World } from '@civilarium/contracts';

// Where things stand on the map, in the style sheet's units: pointy-top cells with corners 1 unit from the middle.

export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const groundHeight: Readonly<Record<Terrain, number>> = { grass: 0.2, forest: 0.2, hills: 0.38, rock: 0.56 };
export const groundOf = (tile: Tile): number => groundHeight[tile.terrain];
export const centerOf = ({ q, r }: Axial): { readonly x: number; readonly z: number } => ({ x: Math.sqrt(3) * (q + r / 2), z: 1.5 * r });

export function tileOf(world: Pick<World, 'map'>, id: TileId): Tile {
  // Tiles are sorted by ID and numbered from 1.
  const tile = world.map.tiles[id - 1];
  if (!tile) throw new Error(`tile ${id} does not exist`);
  return tile;
}

export const pairKey = ([a, b]: TilePair): string => (a < b ? `${a}-${b}` : `${b}-${a}`);

const BRIDGE_HALF = 0.31;
/** The deck's thickness. */
export const BRIDGE_DECK = 0.06;
/** How much level ground a step between two heights takes up. */
const RAMP = 0.22;

/** The ground between two neighboring cells. Over a river there are two parts, with a bridge between them. */
export interface Crossing {
  readonly near: readonly Point[];
  readonly far: readonly Point[];
}

/**
 * Walkers and path surfaces both follow this, so feet stay on the path. A step in the ground is climbed on the lower
 * side, where the slope is in the open.
 */
export function crossing(from: Tile, to: Tile, bridge: boolean): Crossing {
  const [a, b] = [centerOf(from), centerOf(to)];
  const [low, high] = [groundOf(from), groundOf(to)];
  const top = Math.max(low, high);
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const at = (offset: number, y: number): Point => {
    const share = 0.5 + offset / length;
    return { x: a.x + (b.x - a.x) * share, y, z: a.z + (b.z - a.z) * share };
  };
  if (bridge) {
    const deck = top + BRIDGE_DECK;
    return {
      near: [at(-BRIDGE_HALF - RAMP, low), at(-BRIDGE_HALF, deck)],
      far: [at(BRIDGE_HALF, deck), at(BRIDGE_HALF + RAMP, high)],
    };
  }
  return {
    near: low < high ? [at(-RAMP, low), at(0, top)] : [at(0, top)],
    far: low > high ? [at(RAMP, high)] : [],
  };
}

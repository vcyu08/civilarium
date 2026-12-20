import type { IslandMap, Tile, TilePair, WorldView } from '@civilarium/contracts';
import { isFertile } from '@civilarium/runtime/messages';
import { centerOf, crossing, groundOf, pairKey, tileOf } from './layout.ts';
import type { Point } from './layout.ts';
import { mix, palette as c } from './palette.ts';
import { ground, hexagon, ring, slab } from './shapes.ts';
import type { Face, Vec } from './shapes.ts';

// Ground that rarely changes is joined into one mesh each for the island and its paths.

const RIVER_HALF = 0.15;
const RIVER_HALF_DRY = 0.08;
const PATH_HALF = 0.09;
/** Enough to lie on the ground without flickering through it. */
const LIFT = 0.006;
/** Each cell ends in a thin darker line, so cells can be counted. */
const RIM = 0.975;

function groundColor(tile: Tile, dry: boolean): string {
  switch (tile.terrain) {
    case 'grass': return dry ? c.grassDry : isFertile(tile) ? c.fertile : c.grass;
    case 'hills': return dry ? c.hillsDry : c.hills;
    case 'forest': return c.forest;
    case 'rock': return c.rock;
  }
}

/** A flat strip between two points. A sloping one gets sides down to its lower end, so it does not look like paper. */
function strip(a: Point, b: Point, half: number, color: string): Face[] {
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  if (length === 0) return [];
  const [nx, nz] = [(-(b.z - a.z) / length) * half, ((b.x - a.x) / length) * half];
  const corners: Vec[] = [[a.x + nx, a.y, a.z + nz], [b.x + nx, b.y, b.z + nz], [b.x - nx, b.y, b.z - nz], [a.x - nx, a.y, a.z - nz]];
  return a.y === b.y ? [ground(corners, color)] : slab(corners, Math.min(a.y, b.y) - LIFT, color);
}

function riverFaces(map: IslandMap, pair: TilePair, half: number): Face[] {
  const [a, b] = [tileOf({ map }, pair[0]), tileOf({ map }, pair[1])];
  const [from, to] = [centerOf(a), centerOf(b)];
  const y = Math.min(groundOf(a), groundOf(b)) + LIFT / 2;
  const [mx, mz] = [(from.x + to.x) / 2, (from.z + to.z) / 2];
  // Sides are 1 long and neighboring centers are sqrt(3) apart.
  const [sx, sz] = [-(to.z - from.z) / Math.sqrt(3) / 2, (to.x - from.x) / Math.sqrt(3) / 2];
  const ends: [Point, Point] = [{ x: mx - sx, y, z: mz - sz }, { x: mx + sx, y, z: mz + sz }];
    // Three cells meet at each end. The river falls there if the third is lower or is the sea.
  const falls = (p: Point): boolean => {
    const beside = map.tiles.filter((t) => { const at = centerOf(t); return Math.hypot(at.x - p.x, at.z - p.z) < 1.1; });
    return beside.length < 3 || beside.some((t) => groundOf(t) < y - LIFT);
  };
  return [...strip(...ends, half, c.river), ...ends.flatMap((p) => {
    const pool = ring(p.x, y, p.z, 10, half);
    return falls(p) ? slab(pool, 0, c.river) : [ground(pool, c.river)];
  })];
}

export function landFaces(map: IslandMap, dry: boolean): Face[] {
  const cells = map.tiles.flatMap((tile): Face[] => {
    const { x, z } = centerOf(tile);
    const y = groundOf(tile);
    const color = groundColor(tile, dry);
    const [inner, outer] = [hexagon(x, y, z, RIM), hexagon(x, y, z)];
    // A wall between equal cells is never seen, but its top edge would show through the ground as a line of dots.
    const [, ...sides] = slab(outer, 0, color, c.earth);
    const walls = sides.filter((_, i) => {
      const beyond = tile.neighbors[(i + 1) % 6] ?? null;
      return beyond === null || groundOf(tileOf({ map }, beyond)) < y;
    });
    const rim = outer.map((p, i) => {
      const j = (i + 1) % 6;
      return ground([p, outer[j] ?? p, inner[j] ?? p, inner[i] ?? p], mix(color, c.ink, 0.13));
    });
    return [ground(inner, color), ...rim, ...walls].map((face) => ({ ...face, tile: tile.id }));
  });
  const shelf = map.tiles.filter((t) => t.neighbors.includes(null)).map((tile) => {
    const { x, z } = centerOf(tile);
    return ground(hexagon(x, 0.004, z, 1.14), c.shelf);
  });
  const river = map.river.flatMap((pair) => riverFaces(map, pair, dry ? RIVER_HALF_DRY : RIVER_HALF));
  return [...cells, ...shelf, ...river];
}

/** The surfaces of some paths, finished or planned. Bridges add only their ramps here. */
export function pathFaces(world: Pick<WorldView, 'map'>, pairs: readonly TilePair[], color: string): Face[] {
  const bridged = new Set(world.map.river.map(pairKey));
  const ends = new Set(pairs.flat());
  const lifted = (p: Point): Point => ({ ...p, y: p.y + LIFT });
  const hubs = [...ends].flatMap((id) => {
    const tile = tileOf(world, id);
    const { x, z } = centerOf(tile);
    return ground(ring(x, groundOf(tile) + LIFT, z, 10, PATH_HALF), color);
  });
  const strips = pairs.flatMap((pair) => {
    const [a, b] = [tileOf(world, pair[0]), tileOf(world, pair[1])];
    const bridge = bridged.has(pairKey(pair));
    const { near, far } = crossing(a, b, bridge);
    const start: Point = { ...centerOf(a), y: groundOf(a) };
    const end: Point = { ...centerOf(b), y: groundOf(b) };
    const runs = bridge ? [[start, ...near], [...far, end]] : [[start, ...near, ...far, end]];
    return runs.flatMap((run) => run.slice(1).flatMap((point, i) => {
      const last = run[i] ?? point;
      return strip(lifted(last), lifted(point), PATH_HALF, color);
    }));
  });
  return [...hubs, ...strips];
}

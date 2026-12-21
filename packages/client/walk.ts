import type { TileId, WorldView } from '@civilarium/contracts';
import { commutes } from '@civilarium/runtime/messages';
import { centerOf, crossing, groundOf, pairKey, tileOf } from './layout.ts';
import type { Point } from './layout.ts';

/** One worker's walk, as points on the ground from the house door to the place of work. */
export interface Route {
  /** Stays the same while the worker keeps the job. */
  readonly key: string;
  readonly points: readonly Point[];
}

const DOOR_RADIUS = 0.5;
/** Clear of the hall, the widest building a path can lead past. */
const PASSING_RADIUS = 0.78;
const WORK_RADIUS = 0.68;
/** Between the crop rows, one worker to a row. */
const farmSpots = [{ x: -0.35, z: -0.24 }, { x: 0.3, z: 0 }, { x: -0.1, z: 0.24 }, { x: 0.42, z: -0.24 }] as const;
const FARM_SOIL = 0.04;

const around = (center: { readonly x: number; readonly z: number }, angle: number, radius: number, y: number): Point =>
  ({ x: center.x + radius * Math.cos(angle), y, z: center.z + radius * Math.sin(angle) });

/** Points along the shorter way round a building. */
function detour(center: { readonly x: number; readonly z: number }, y: number, from: number, to: number): Point[] {
  const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  const steps = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 9)));
  return Array.from({ length: steps + 1 }, (_, i) => around(center, from + (turn * i) / steps, PASSING_RADIUS, y));
}

/** Every worker's walk. The engine chose the cells; this only places the steps between them. */
export function routesIn(world: WorldView): Route[] {
  const buildings = new Map(world.buildings.map((b) => [b.tileId, b]));
  const bridges = new Set(world.edges.filter((e) => e.mode === 'bridge').map((e) => pairKey(e.endpoints)));

  const place = (tiles: readonly TileId[], worker: number, workers: number): Point[] => {
    const cells = tiles.map((id) => tileOf(world, id));
    const points: Point[] = [];
    cells.forEach((cell, i) => {
      const center = centerOf(cell);
      const y = groundOf(cell);
      const toward = (other: typeof cell | undefined): number => {
        const next = centerOf(other ?? cell);
        return Math.atan2(next.z - center.z, next.x - center.x);
      };
      const [before, after] = [cells[i - 1], cells[i + 1]];
      if (!before) points.push(around(center, toward(after), DOOR_RADIUS, y));
      else if (!after) {
        const spot = farmSpots[worker % farmSpots.length];
        if (buildings.get(cell.id)?.type === 'farm' && spot) points.push({ x: center.x + spot.x, y: y + FARM_SOIL, z: center.z + spot.z });
        else points.push(around(center, toward(before) + (worker - (workers - 1) / 2) * 0.6, WORK_RADIUS, y));
      } else if (buildings.has(cell.id)) points.push(...detour(center, y, toward(before), toward(after)));
      else points.push({ ...center, y });
      if (after) {
        const { near, far } = crossing(cell, after, bridges.has(pairKey([cell.id, after.id])));
        points.push(...near, ...far);
      }
    });
    return points;
  };

  const staff = new Map(world.buildings.map((b) => [b.id, b.assignedIds.length]));
  return commutes(world).map(({ building, worker, tiles }) =>
    ({ key: `${building}:${worker}`, points: place(tiles, worker, staff.get(building) ?? 1) }));
}

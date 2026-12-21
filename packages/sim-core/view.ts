import { recipeOf } from '@civilarium/content';
import { dayOfTick } from '@civilarium/contracts';
import type { BuildingId, BuildingType, CitizenId, TileId, WorldView } from '@civilarium/contracts';
import { routeFromHome } from './commute.ts';
import { ageInYears, isSick } from './people.ts';
import { isDry } from './production.ts';
import { routeBetween } from './routes.ts';
import { shiftsAt } from './staffing.ts';

// Reads for display, using the same rules the engine runs on. Nothing here feeds back into the world.
export { isCoastal, isFertile } from './sites.ts';

/** One worker's way to work. */
export interface Commute {
  readonly building: BuildingId;
  readonly citizen: CitizenId;
  /** Counts from 0 within the building, so workers can stand side by side. */
  readonly worker: number;
  /** Every cell from home to work, both included. */
  readonly tiles: readonly TileId[];
}

/**
 * Each worker walks from their own home (M05); the sick stay home and whoever covers walks in their place, from their
 * own home. Workers without a route stay at home. The crew is in `outings`, so the hall has no commute here.
 */
export function commutes(world: WorldView): Commute[] {
  return world.buildings.filter((b) => b.type !== 'hall').flatMap((building) =>
    shiftsAt(world, building).flatMap(({ citizenId, slot }) => {
      const citizen = world.citizens.find((c) => c.id === citizenId);
      const route = citizen ? routeFromHome(world, citizen, building) : null;
      return route ? [{ building: building.id, citizen: citizenId, worker: slot, tiles: route.tiles }] : [];
    }));
}

export const isDrySeason = (world: WorldView): boolean => isDry(dayOfTick(world.tick));

/** Workers at full staffing, or 0 where nobody works. */
export const jobsAt = (type: BuildingType): number => recipeOf(type)?.jobs ?? 0;

/** Why a resident is out of doors (GDD section 04, appearance table). */
export type OutingKind = 'work' | 'crew' | 'study' | 'idle' | 'play';

/** One resident out of doors: where from, where to, and why. */
export interface Outing {
  readonly citizen: CitizenId;
  readonly kind: OutingKind;
  /** Where they are going: the workplace, the school, the hall, or their own house for a child at play. */
  readonly building: BuildingId;
  /** Counts from 0 among those going to the same building for the same reason, so they can stand side by side. */
  readonly slot: number;
  /** Every cell from home to there, both included. A child at play has only the home cell. */
  readonly tiles: readonly TileId[];
}

/**
 * Phase 2 Task 12: every resident who is out. Workers and those covering go to work, the crew to the active site
 * (or the hall when there is none), students to school, idle adults to the hall, and children play by their door.
 * The sick stay home; so does anyone without a home or a way there.
 */
export function outings(world: WorldView): Outing[] {
  const day = dayOfTick(world.tick);
  const out: Outing[] = commutes(world).map((c) => ({ citizen: c.citizen, kind: 'work', building: c.building, slot: c.worker, tiles: c.tiles }));
  const placed = new Set(out.map((o) => o.citizen));
  const homeOf = (id: CitizenId) => {
    const citizen = world.citizens.find((c) => c.id === id);
    return world.buildings.find((b) => b.id === citizen?.homeId);
  };
  const hall = world.buildings.find((b) => b.type === 'hall');
  const active = world.queue.find((p) => p.state === 'active');
  const site = active ? ('tileId' in active ? [active.tileId] : active.edge) : [];
  const counts = new Map<string, number>();
  const add = (citizen: CitizenId, kind: OutingKind, building: BuildingId, tiles: readonly TileId[]): void => {
    const key = `${kind}:${building}`;
    const slot = counts.get(key) ?? 0;
    counts.set(key, slot + 1);
    out.push({ citizen, kind, building, slot, tiles });
    placed.add(citizen);
  };
  if (hall) {
    for (const { citizenId } of shiftsAt(world, hall)) {
      const home = homeOf(citizenId);
      if (!home) continue;
      const toSite = site.map((tile) => routeBetween(world, home.tileId, tile)).find((r) => r !== null);
      const route = toSite ?? routeBetween(world, home.tileId, hall.tileId);
      if (route) add(citizenId, 'crew', hall.id, route.tiles);
    }
  }
  for (const c of world.citizens) {
    if (c.status !== 'living' || placed.has(c.id) || isSick(c, world.tick)) continue;
    const home = homeOf(c.id);
    if (!home) continue;
    const school = world.buildings.find((b) => b.id === c.study?.schoolId);
    if (school) {
      const route = routeBetween(world, home.tileId, school.tileId);
      if (route) add(c.id, 'study', school.id, route.tiles);
    } else if (c.workplaceId === null && ageInYears(c, day) < 16) add(c.id, 'play', home.id, [home.tileId]);
    else if (c.workplaceId === null && hall) {
      const route = routeBetween(world, home.tileId, hall.tileId);
      if (route) add(c.id, 'idle', hall.id, route.tiles);
    }
  }
  return out.sort((a, b) => a.citizen - b.citizen);
}

/** The houses with someone ill inside, whose doors show a cloth (GDD section 04). */
export function sickHomes(world: WorldView): TileId[] {
  const homes = new Set(world.citizens.filter((c) => c.status === 'living' && isSick(c, world.tick)).map((c) => c.homeId));
  return world.buildings.filter((b) => homes.has(b.id)).map((b) => b.tileId);
}

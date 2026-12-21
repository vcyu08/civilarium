import { CREW_SIZE, RAMP, recipeOf, SCHOOL } from '@civilarium/content';
import { dayOfTick, permille } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, CitizenId, Permille, World, WorldView } from '@civilarium/contracts';
import { healthyIdleAdults, isSick } from './people.ts';

/** Every place a building has. The hall's are the construction crew's, and the school's its teachers'. */
export function allSeatsAt(building: Building): number {
  if (building.type === 'hall') return CREW_SIZE;
  if (building.type === 'school') return SCHOOL.teachers;
  return recipeOf(building.type)?.jobs ?? 0;
}

/** The places a building offers: all of them unless the village has offered fewer (decision 9). */
export const seatsAt = (building: Building): number => Math.min(allSeatsAt(building), building.places ?? Infinity);

/**
 * PHASE-2: citizens choose jobs (M09, Task 8). Until then idle adults fill open places, oldest building first and
 * lowest citizen ID first, passing over the sick. A worker new to a building starts today at the M14 newcomer ramp of 0.6. PHASE-2: a
 * graduate of the building's trade starts at 0.8 once school exists (Task 9).
 */
export function fillJobs(world: World): void {
  const idle = healthyIdleAdults(world).map((c) => c.id);
  const hired = new Map<CitizenId, BuildingId>();
  world.buildings = world.buildings.map((building) => {
    const taken = idle.splice(0, Math.max(0, seatsAt(building) - building.assignedIds.length));
    if (taken.length === 0) return building;
    for (const citizenId of taken) hired.set(citizenId, building.id);
    return { ...building, assignedIds: [...building.assignedIds, ...taken].sort((a, b) => a - b) };
  });
  if (hired.size === 0) return;
  const today = dayOfTick(world.tick);
  world.citizens = world.citizens.map((c) => {
    const workplaceId = hired.get(c.id);
    return workplaceId === undefined ? c : { ...c, workplaceId, ramp: permille(RAMP.newcomer), hiredDay: today };
  });
}

/** One place worked today: by its own worker, or by whoever covers for them. `slot` is the place's index. */
export interface Shift {
  readonly citizenId: CitizenId;
  readonly ramp: Permille;
  readonly slot: number;
}

/**
 * Who works each place today. The sick stay home (M15). Phase 2 decision 7: a healthy idle adult covers a sick
 * worker's place until they return, at the newcomer ramp, oldest building first and lowest citizen ID first.
 * Covering is worked out afresh each day, so it changes nothing in the saved world.
 */
export function shifts(world: WorldView): ReadonlyMap<BuildingId, readonly Shift[]> {
  const cover = healthyIdleAdults(world).map((c) => c.id);
  const citizens = new Map<CitizenId, Citizen>(world.citizens.map((c) => [c.id, c]));
  const byBuilding = new Map<BuildingId, readonly Shift[]>();
  for (const building of [...world.buildings].sort((a, b) => a.id - b.id)) {
    byBuilding.set(building.id, building.assignedIds.flatMap((citizenId, slot): Shift[] => {
      const worker = citizens.get(citizenId);
      if (!worker) return [];
      if (!isSick(worker, world.tick)) return [{ citizenId, ramp: worker.ramp, slot }];
      const covering = cover.shift();
      return covering === undefined ? [] : [{ citizenId: covering, ramp: permille(RAMP.newcomer), slot }];
    }));
  }
  return byBuilding;
}

export const shiftsAt = (world: WorldView, building: Building): readonly Shift[] => shifts(world).get(building.id) ?? [];

/** The construction crew at work today: the hall's shifts. */
export function crewSize(world: WorldView): number {
  const hall = world.buildings.find((b) => b.type === 'hall');
  return hall ? shiftsAt(world, hall).length : 0;
}

/** Healthy idle adults covering nobody, who gather driftwood. */
export function freeHands(world: WorldView): number {
  const covering = new Set([...shifts(world).values()].flat().map((s) => s.citizenId));
  return healthyIdleAdults(world).filter((c) => !covering.has(c.id)).length;
}

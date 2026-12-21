import { CREW_SIZE, recipeOf } from '@civilarium/content';
import { permille } from '@civilarium/contracts';
import type { Building, BuildingId, CitizenId, World } from '@civilarium/contracts';
import { idleAdults } from './people.ts';

/** Places a building offers. The hall's are the construction crew's. */
export const seatsAt = (building: Building): number => (building.type === 'hall' ? CREW_SIZE : recipeOf(building.type)?.jobs ?? 0);

/**
 * PHASE-2: citizens choose jobs (M09, Task 8). Until then idle adults fill open places, oldest building first and
 * lowest citizen ID first. A worker new to a building starts at the M14 ramp of 0.6.
 */
export function fillJobs(world: World): void {
  const idle = idleAdults(world).map((c) => c.id);
  const hired = new Map<CitizenId, BuildingId>();
  world.buildings = world.buildings.map((building) => {
    const taken = idle.splice(0, Math.max(0, seatsAt(building) - building.assignedIds.length));
    if (taken.length === 0) return building;
    for (const citizenId of taken) hired.set(citizenId, building.id);
    return { ...building, assignedIds: [...building.assignedIds, ...taken].sort((a, b) => a - b) };
  });
  if (hired.size === 0) return;
  world.citizens = world.citizens.map((c) => {
    const workplaceId = hired.get(c.id);
    return workplaceId === undefined ? c : { ...c, workplaceId, ramp: permille(600) };
  });
}

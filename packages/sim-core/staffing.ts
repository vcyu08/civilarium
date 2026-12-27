import { jobsOf, RAMP } from '@civilarium/content';
import { dayOfTick, permille, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, CitizenId, Permille, World, WorldView } from '@civilarium/contracts';
import { healthyIdleAdults, isSick } from './people.ts';

/** Every place a building has. The hall's are the construction crew's, and the school's its teachers'. */
export const allSeatsAt = (building: Building): number => jobsOf(building.type);

/** The places a building offers: all of them unless the village has offered fewer (decision 9). */
export const seatsAt = (building: Building): number => Math.min(allSeatsAt(building), building.places ?? Infinity);

/**
 * Civilarium 1.3 decision 1: whether the last day close recorded anyone going without food or water. Shortages are
 * written at day close, so before today's close the last one is yesterday's, and during it, today's.
 */
export function shortAtLastClose(world: WorldView): boolean {
  const today = dayOfTick(world.tick);
  const last = world.tick % TICKS_PER_DAY === TICKS_PER_DAY - 1 ? today : today - 1;
  for (let i = world.shortages.length - 1; i >= 0; i -= 1) {
    const day = dayOfTick(world.shortages[i]?.tick ?? world.tick);
    if (day === last) return true;
    if (day < last) return false;
  }
  return false;
}

/**
 * Civilarium 1.3 decisions 1 and 3: with nothing in the queue and the last day close short of food or water, the
 * crew stands down. Worked out afresh each time, so it writes nothing to the saved world.
 */
export const crewStandsDown = (world: WorldView): boolean => world.queue.length === 0 && shortAtLastClose(world);

/** The places a building offers in the game today: none at the hall while the crew stands down (1.3 decision 2). */
export const seatsIn = (world: WorldView, building: Building): number =>
  (building.type === 'hall' && crewStandsDown(world) ? 0 : seatsAt(building));

/**
 * The Phase 1 harness only (villageRules, kept for A02 and A06): idle adults fill open places, oldest building first
 * and lowest citizen ID first, passing over the sick, at the M14 newcomer ramp of 0.6. In the game, citizens choose
 * their jobs by M09 in sim-systems.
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
  if (pinned?.world === world) return pinned.shifts;
  // A pin for another world, such as a hypothetical view, does not apply here.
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

/** The shifts held fixed while `read` runs, set by pinShifts. */
let pinned: { readonly world: WorldView; readonly shifts: ReadonlyMap<BuildingId, readonly Shift[]> } | null = null;

/**
 * Phase 5 Task 10 (TDD section 10): runs `read`, which must not change the world, with today's shifts worked out once
 * instead of on every call. M09's month close scores every option for every citizen, and each score asks for shifts.
 */
export function pinShifts<T>(world: WorldView, read: () => T): T {
  if (pinned?.world === world) return read();
  const outer = pinned;
  pinned = { world, shifts: shifts(world) };
  try {
    return read();
  } finally {
    pinned = outer;
  }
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

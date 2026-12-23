import { milliunits } from '@civilarium/contracts';
import type {
  BuildingId, CitizenId, CommandRefusal, Demolish, HouseholdId, Milliunits, Transfer, World, WorldView,
} from '@civilarium/contracts';
import { facilities, freeBeds, HALL, ruinOf, salvageOf } from '@civilarium/sim-core';
import type { Plan } from '@civilarium/sim-core';
import { depart } from './migration.ts';

// Phase 4 Task 9, decision 9: demolition returns one quarter of the materials and previews displacement (GDD section 03).
// Phase 9 decision 2: clearing a ruin is a demolition too, paying back its approved share; no one lives or works in a ruin.

export interface DemolitionPreview {
  /** The materials that come back to the hall. */
  readonly back: { readonly wood: number; readonly stone: number };
  /** Who loses a job, and who loses a school place. */
  readonly jobs: readonly CitizenId[];
  readonly students: readonly CitizenId[];
  /** Households that lose their home: those that find beds elsewhere at once, and those that leave the island. */
  readonly moves: readonly HouseholdId[];
  readonly leaves: readonly HouseholdId[];
}

/** A quarter of a cost, rounded down to whole units, as cancelling rounds its half. */
const quarter = (cost: Milliunits): number => Math.floor(cost / 4000) * 1000;

/**
 * Pulls the building down in `world`: its workers and students are freed, its tile's revision moves, and each
 * household that lived there, by ID, takes the first house with beds for all of it, or leaves the island.
 */
function pullDown(world: World, buildingId: BuildingId): Omit<DemolitionPreview, 'back'> {
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building) throw new Error(`building ${buildingId} is not standing`);
  const jobs = world.citizens.filter((c) => c.workplaceId === buildingId).map((c) => c.id);
  const students = world.citizens.filter((c) => c.study?.schoolId === buildingId).map((c) => c.id);
  const homeless = world.households.filter((h) => h.dwellingId === buildingId && h.memberIds.length > 0).sort((a, b) => a.id - b.id);
  world.buildings = world.buildings.filter((b) => b.id !== buildingId);
  world.tileRevisions[building.tileId - 1] = (world.tileRevisions[building.tileId - 1] ?? 0) + 1;
  world.citizens = world.citizens.map((c) => ({
    ...c,
    ...(c.workplaceId === buildingId ? { workplaceId: null, hiredDay: null, path: [] } : {}),
    ...(c.study?.schoolId === buildingId ? { study: null } : {}),
    ...(c.homeId === buildingId ? { homeId: null } : {}),
  }));
  world.extraPlaces = world.extraPlaces.filter((p) => p.schoolId !== buildingId);
  world.proposals = world.proposals.filter((p) => p.buildingId !== buildingId);
  const moves: HouseholdId[] = [];
  const leaves: HouseholdId[] = [];
  for (const household of homeless) {
    const house = world.buildings.filter((b) => b.type === 'house').sort((a, b) => a.id - b.id)
      .find((b) => freeBeds(world, b) >= household.memberIds.length);
    if (!house) {
      depart(world, household.id, 0);
      leaves.push(household.id);
      continue;
    }
    world.households = world.households.map((h) => (h.id === household.id ? { ...h, dwellingId: house.id } : h));
    world.citizens = world.citizens.map((c) => (household.memberIds.includes(c.id) ? { ...c, homeId: house.id } : c));
    moves.push(household.id);
  }
  return { jobs, students, moves, leaves };
}

/** Clears a ruin: its cell is free again, and its revision moves. */
function clearRuin(world: World, buildingId: BuildingId): void {
  const ruin = ruinOf(world, buildingId);
  if (!ruin || !world.campaign) throw new Error(`ruin ${buildingId} is not standing`);
  world.campaign.ruins = world.campaign.ruins.filter((r) => r.id !== buildingId);
  world.tileRevisions[ruin.tileId - 1] = (world.tileRevisions[ruin.tileId - 1] ?? 0) + 1;
}

const refundOf = (world: WorldView, buildingId: BuildingId) => {
  const ruin = ruinOf(world, buildingId);
  if (ruin) return salvageOf(ruin.type);
  const type = world.buildings.find((b) => b.id === buildingId)?.type;
  const cost = type === undefined || type === 'hall' ? null : facilities[type];
  return { wood: cost ? quarter(cost.wood) : 0, stone: cost ? quarter(cost.stone) : 0 };
};

/** What demolishing would do, worked out on a copy of the world, or null for the hall or a building not standing. */
export function demolitionPreview(world: WorldView, buildingId: BuildingId): DemolitionPreview | null {
  if (ruinOf(world, buildingId)) return { back: refundOf(world, buildingId), jobs: [], students: [], moves: [], leaves: [] };
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building || building.type === 'hall') return null;
  // The world is plain data (TDD section 02), so a JSON copy is exact; this runs only when the player asks.
  const copy = JSON.parse(JSON.stringify(world)) as World;
  return { back: refundOf(world, buildingId), ...pullDown(copy, buildingId) };
}

export function planDemolish(world: WorldView, { seq, buildingId, tileRevision }: Demolish): Plan<CommandRefusal> {
  const building = world.buildings.find((b) => b.id === buildingId) ?? ruinOf(world, buildingId);
  if (!building) return { ok: false, reason: 'unknown-building' };
  if (building.type === 'hall') return { ok: false, reason: 'protected' };
  const ruin = ruinOf(world, buildingId) !== undefined;
  if ((world.tileRevisions[building.tileId - 1] ?? 0) !== tileRevision) return { ok: false, reason: 'stale-tile' };
  const back = refundOf(world, buildingId);
  const transfers = (['wood', 'stone'] as const).flatMap((commodity): Transfer[] =>
    back[commodity] > 0 ? [{ source: 'external:demolition', destination: HALL, commodity, quantity: milliunits(back[commodity]) }] : []);
  return {
    ok: true, causeId: `command:${seq}`, transfers,
    commit: (next) => { if (ruin) clearRuin(next, buildingId); else pullDown(next, buildingId); return undefined; },
  };
}

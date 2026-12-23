import { BUILDING_EFFECTS } from '@civilarium/content';
import { milliunits } from '@civilarium/contracts';
import type { BuildingId, CitizenId, World, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import { cells, hexDistance } from './hex.ts';
import { isDiscovered } from './known.ts';
import { balance, post } from './ledger.ts';
import { livingCitizens } from './people.ts';
import { shiftsAt } from './staffing.ts';
import { workshopSaving } from './effects.ts';

// Phase 3 Task 5: what the workshop and clinic do (GDD section 03). The granary is in capacityOf; the market's
// matching comes with Task 7.

const { workshop } = BUILDING_EFFECTS;

/** A building is at work today when at least one of its people is. No partial effect at partial staffing, approved as it stood (Phase 9 Task 10). */
export const atWork = (world: WorldView, buildingId: BuildingId): boolean => {
  const building = world.buildings.find((b) => b.id === buildingId);
  return building !== undefined && shiftsAt(world, building).length > 0;
};

/** The farms a workshop reaches, nearest first, then by ID: its neighbours, or with Guilds those within two cells. */
export function workshopFarms(world: WorldView, workshopId: BuildingId): BuildingId[] {
  const at = world.buildings.find((b) => b.id === workshopId);
  const from = at ? cells[at.tileId - 1] : undefined;
  if (!from) return [];
  const reach = isDiscovered(world, 'guilds') ? workshop.guildsReach : workshop.reach;
  return world.buildings
    .flatMap((b) => {
      const cell = b.type === 'farm' ? cells[b.tileId - 1] : undefined;
      const distance = cell ? hexDistance(from, cell) : Infinity;
      return distance <= reach ? [{ id: b.id, distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance || a.id - b.id)
    .slice(0, workshop.farms)
    .map((f) => f.id);
}

/**
 * Day close, before farms harvest: each staffed workshop in ID order takes its wood and stone from the hall, if the
 * hall has both, and boosts its farms. A farm counts one workshop's boost. Returns each boosted farm's boost.
 */
export function runWorkshops(world: World): Map<BuildingId, number> {
  const boosts = new Map<BuildingId, number>();
  const times = isDiscovered(world, 'guilds') ? workshop.guildsInputs : 1;
  const wood = workshop.wood * times;
  const stone = workshop.stone * times;
  for (const w of world.buildings.filter((b) => b.type === 'workshop')) {
    const farms = workshopFarms(world, w.id).filter((id) => !boosts.has(id));
    if (farms.length === 0 || !atWork(world, w.id)) continue;
    // Phase 5 Task 6: a busy workshop saves one wood at its next cycle, then the saving is spent.
    const saved = Math.min(wood, workshopSaving(world, w.id));
    if (balance(world, HALL, 'wood') < wood - saved || balance(world, HALL, 'stone') < stone) continue;
    post(world, {
      causeId: `building:${w.id}`, recipeId: 'workshop',
      transfers: [
        ...(wood - saved > 0 ? [{ source: HALL, destination: 'external:workshop', commodity: 'wood', quantity: milliunits(wood - saved) } as const] : []),
        { source: HALL, destination: 'external:workshop', commodity: 'stone', quantity: milliunits(stone) },
      ],
    });
    if (saved > 0) world.effects = world.effects.filter((e) => !(e.event === 'busyWorkshop' && e.buildingId === w.id));
    for (const id of farms) boosts.set(id, workshop.boost);
  }
  return boosts;
}

/**
 * The residents staffed clinics cover, 24 each, children and adults alike, lowest citizen ID first (by ID,
 * not by distance from home; approved as it stood (Phase 9 Task 10)).
 */
export function clinicCovered(world: WorldView): Set<CitizenId> {
  const clinics = world.buildings.filter((b) => b.type === 'clinic' && atWork(world, b.id)).length;
  return new Set(livingCitizens(world).slice(0, clinics * BUILDING_EFFECTS.clinicResidents).map((c) => c.id));
}

import { BUILDING_EFFECTS, EFFECTS, hallCapacity, WALK_MINUTES } from '@civilarium/content';
import type { Recipe } from '@civilarium/content';
import { milliunits } from '@civilarium/contracts';
import type { BuildingId, BuildingType, Edge, Good, ResearchId, TileId, World, WorldView } from '@civilarium/contracts';
import { isDiscovered } from './known.ts';
import { balance, post } from './ledger.ts';
import { terrainBonus } from './production.ts';
import { HALL } from './accounts.ts';

// Phase 3 Task 4: what each discovery changes (GDD section 04; content EFFECTS). Unlocked buildings are gated in
// projects.ts by the facilities table.

/** A recipe as research has changed it: Crop rotation softens the dry season. */
export function recipeIn(world: WorldView, recipe: Recipe): Recipe {
  const rotated = recipe.dryYield !== undefined && isDiscovered(world, 'cropRotation') ? { ...recipe, dryYield: EFFECTS.cropRotationDryYield } : recipe;
  // Phase 8 decision 2: in a rival game, water comes out of the shared aquifer.
  return world.rival && rotated.commodity === 'water' && !rotated.stock ? { ...rotated, stock: 'aquifer' } : rotated;
}

/**
 * A scenario start (GDD section 08 greybox): the island begins with these projects known. Only for a new world, before
 * its first save, so replays start from it like any other state.
 */
export function knownFromStart(world: World, projects: readonly ResearchId[]): void {
  if (world.tick !== 0) throw new Error('an opening applies only to a new island');
  for (const project of projects) if (!isDiscovered(world, project)) world.discoveries.push({ project, tick: world.tick });
}

/** The greybox opening: Tools and Writing known, so the school stands as early as it did in Phase 2. */
export const GREYBOX_KNOWN: readonly ResearchId[] = ['tools', 'writing'];

/** M02's A bonus for a building, terrain's and research's together: Tools for quarries, Nets for docks. */
export function bonusAt(world: WorldView, type: BuildingType, recipe: Recipe, tileId: TileId): number {
  const tools = type === 'quarry' && isDiscovered(world, 'tools') ? EFFECTS.toolsQuarryBonus : 0;
  const nets = type === 'dock' && isDiscovered(world, 'nets') ? EFFECTS.netsDockBonus : 0;
  return terrainBonus(recipe, world.map.river, tileId) + tools + nets;
}

/** What the hall holds of a good: Cisterns adds 240 water, and each granary 1,800 food. */
export const capacityOf = (world: WorldView, good: Good): number =>
  hallCapacity[good] + (good === 'water' && isDiscovered(world, 'cisterns') ? EFFECTS.cisternsWater : 0)
  + (good === 'food' ? world.buildings.filter((b) => b.type === 'granary').length * BUILDING_EFFECTS.granaryFood : 0);

/** The walk along a new path: Roads paves it. Bridges keep their cost. */
export const pathMinutes = (world: WorldView): number => (isDiscovered(world, 'roads') ? EFFECTS.pavedMinutes : WALK_MINUTES);

/** Roads paves every path at once (Phase 3 decision 8), which changes routes, so the topology version rises. */
export function paveAll(world: World): void {
  world.edges = world.edges.map((e): Edge => (e.mode === 'path' ? { ...e, costMinutes: EFFECTS.pavedMinutes } : e));
  world.topologyVersion += 1;
}

/**
 * Irrigation: each worked farm, in ID order, takes 4 water while the hall holds that much beyond the day's need
 * (TDD section 05), and gains 25% of base yield. Returns the farms watered today.
 */
export function irrigate(world: World, farms: readonly BuildingId[], need: number): Set<BuildingId> {
  const watered = new Set<BuildingId>();
  if (!isDiscovered(world, 'irrigation')) return watered;
  let spare = balance(world, HALL, 'water') - need;
  for (const id of farms) {
    if (spare < EFFECTS.irrigationWater) break;
    post(world, { causeId: `irrigation:${id}`, transfers: [{ source: HALL, destination: 'external:irrigation', commodity: 'water', quantity: milliunits(EFFECTS.irrigationWater) }] });
    spare -= EFFECTS.irrigationWater;
    watered.add(id);
  }
  return watered;
}

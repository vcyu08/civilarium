import { BEDS_PER_HOUSE, dailyNeed, driftwood, hallCapacity, recipeOf, startingStock } from '@civilarium/content';
import { allocateId, dayOfTick, milliunits, multiply } from '@civilarium/contracts';
import type { Building, BuildingId, Command, CommandRefusal, Good, StoreAccount, Transfer, World, WorldView } from '@civilarium/contracts';
import { HALL, RESERVED } from './accounts.ts';
import type { Rules } from './clock.ts';
import { updateConstruction, workOnProject } from './construction.ts';
import { addEdge, reopenEdges } from './edges.ts';
import { balance, openStore, post } from './ledger.ts';
import { dailyOutput, terrainBonus } from './production.ts';
import { advanceResearch, makeKnowledge } from './research.ts';
import { fromSeams, openSeams, seamLeft } from './seams.ts';
import { planCommand } from './projects.ts';
import { routeBetween } from './routes.ts';
import { population, settleFounders, settleHousehold } from './people.ts';
import { laborAt } from './skill.ts';
import { fillJobs, freeHands, shiftsAt } from './staffing.ts';
import { createWorld } from './world.ts';

const GOODS: readonly Good[] = ['food', 'water', 'wood', 'stone'];
const NEEDS = ['food', 'water'] as const;

export const beds = (world: WorldView): number => world.buildings.filter((b) => b.type === 'house').length * BEDS_PER_HOUSE;

/** A world at day 1 with the founders, their buildings and their stock (GDD section 02). */
export function createVillage(seed: string): World {
  const world = createWorld(seed);
  for (const site of world.map.sites) {
    const { id, cursor } = allocateId<BuildingId>(world.nextId);
    world.nextId = cursor;
    world.buildings.push({
      id, type: site.facility, tileId: site.tileId, assignedIds: [], remainder: 0,
    });
  }
  for (const pair of world.map.paths) addEdge(world, pair);
  openStore(world, HALL);
  openStore(world, RESERVED);
  post(world, {
    causeId: 'founding',
    transfers: startingStock.map((item) => ({ ...item, source: 'external:founding', destination: HALL }) as Transfer),
  });
  settleFounders(world);
  return world;
}

const storeOf = (building: Building): StoreAccount => `store:building:${building.id}`;

const reachesHall = (world: WorldView, building: Building): boolean => {
  const hall = world.buildings.find((b) => b.type === 'hall');
  return hall !== undefined && routeBetween(world, building.tileId, hall.tileId) !== null;
};

/** Goods with no route to the hall stay at their origin (TDD M05), in a store opened the first time that happens. */
function deliveryStore(world: World, building: Building): StoreAccount {
  if (reachesHall(world, building)) return HALL;
  const own = storeOf(building);
  if (!world.accounts[own]) openStore(world, own);
  return own;
}

/** Sends on whatever waited for a route. PHASE-3: edge capacity limits how much moves in a day. */
function deliverWaiting(world: World): void {
  for (const building of world.buildings) {
    const own = storeOf(building);
    if (!world.accounts[own] || !reachesHall(world, building)) continue;
    const transfers = GOODS.flatMap((commodity): Transfer[] => {
      const quantity = milliunits(balance(world, own, commodity));
      return quantity > 0 ? [{ source: own, destination: HALL, commodity, quantity }] : [];
    });
    if (transfers.length > 0) post(world, { causeId: `delivery:${building.id}`, transfers });
  }
}

function produce(world: World): void {
  const day = dayOfTick(world.tick);
  world.buildings = world.buildings.map((building) => {
    const recipe = recipeOf(building.type);
    if (!recipe) return building;
    const labor = laborAt(world, building);
    if (recipe.seam && labor > 0) openSeams(world, building);
    const seam = recipe.seam ? seamLeft(world, building.id) : null;
    const made = dailyOutput(
      recipe, shiftsAt(world, building).length, day, building.remainder, labor,
      terrainBonus(recipe, world.map.river, building.tileId), seam && seam.total > 0 ? seam.left / seam.total : seam ? 0 : 1,
    );
    // M02's hard limit: a seam gives no more than it holds, and once it would, it gives the rest and carries nothing.
    const { quantity, remainder } = seam && made.quantity >= seam.left ? { quantity: seam.left, remainder: 0 } : made;
    const destination = deliveryStore(world, building);
    // The ledger takes only positive quantities, so an idle building posts nothing.
    if (quantity > 0) {
      post(world, {
        causeId: `building:${building.id}`,
        recipeId: building.type,
        transfers: seam
          ? fromSeams(world, building, quantity, destination)
          : [{ source: `external:${building.type}`, destination, commodity: recipe.commodity, quantity }],
      });
    }
    return { ...building, remainder };
  });
}

/** Fallen branches and driftwood, so construction can always restart (TDD section 05). Judged before the day's output arrives. */
function gatherDriftwood(world: World): void {
  const quantity = multiply(driftwood.perAdult, freeHands(world));
  if (balance(world, HALL, 'wood') >= driftwood.below || quantity === 0) return;
  post(world, { causeId: 'driftwood', transfers: [{ source: 'external:driftwood', destination: HALL, commodity: 'wood', quantity }] });
}

/** Everyone eats and drinks from public stores. Need the stores cannot meet is recorded, not carried as debt. */
function consume(world: World): void {
  const transfers: Transfer[] = [];
  for (const commodity of NEEDS) {
    const need = multiply(dailyNeed[commodity], population(world));
    const quantity = milliunits(Math.min(need, balance(world, HALL, commodity)));
    if (quantity > 0) transfers.push({ source: HALL, destination: 'external:consumed', commodity, quantity });
    if (quantity < need) world.shortages.push({ tick: world.tick, commodity, quantity: milliunits(need - quantity) });
  }
  if (transfers.length > 0) post(world, { causeId: 'daily-needs', transfers });
}

/** TDD section 03 puts waste after consumption, so a full store still keeps what is left once everyone has eaten. */
function discardOverflow(world: World): void {
  const transfers = GOODS.flatMap((commodity): Transfer[] => {
    const over = balance(world, HALL, commodity) - hallCapacity[commodity];
    return over > 0 ? [{ source: HALL, destination: 'external:waste', commodity, quantity: milliunits(over) }] : [];
  });
  if (transfers.length > 0) post(world, { causeId: 'storage-full', transfers });
}

// The Phase 1 harness only (villageRules, kept for A02 and A06): the game uses M13 migration in sim-systems instead.
// On Aurel it brings one adult and one child on each of these days.
const ARRIVAL_DAYS: readonly number[] = [30, 60];

function arrive(world: World): void {
  if (ARRIVAL_DAYS.includes(dayOfTick(world.tick))) settleHousehold(world, { adults: 1, children: 1 });
}

/** Dawn's work on the land: routes reopen and finished construction opens (TDD section 03). */
export function dawnWorks(world: World): void {
  reopenEdges(world);
  updateConstruction(world);
}

export const villageRules: Rules<Command, CommandRefusal> = {
  plan: planCommand,
  dawn: (world) => {
    dawnWorks(world);
    fillJobs(world);
  },
  dayClose: (world) => {
    workOnProject(world);
    gatherDriftwood(world);
    produce(world);
    makeKnowledge(world);
    advanceResearch(world);
    deliverWaiting(world);
    consume(world);
    discardOverflow(world);
  },
  monthClose: arrive,
};

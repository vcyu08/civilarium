import { BEDS_PER_HOUSE, dailyNeed, driftwood, EFFECTS, recipeOf, startingStock } from '@civilarium/content';
import { allocateId, dayOfTick, milliunits, multiply } from '@civilarium/contracts';
import type { Building, BuildingId, Command, CommandRefusal, Founding, Good, StoreAccount, Transfer, WaterChoice, World, WorldView } from '@civilarium/contracts';
import { HALL, RESERVED } from './accounts.ts';
import type { Rules } from './clock.ts';
import { updateConstruction, workOnProject } from './construction.ts';
import { addEdge, reopenEdges } from './edges.ts';
import { balance, openStore, post } from './ledger.ts';
import { bonusAt, capacityOf, irrigate, recipeIn } from './discoveries.ts';
import { runWorkshops } from './facilities.ts';
import { expireEffects, yieldShare } from './effects.ts';
import { campsAllowed, openingLevels, regrow, shareStock, stockAccount, stockFloor, stockLevel, stocksIn } from './ecology.ts';
import { AQUIFER, COOPERATION, EXTRACT_SHARE, NEUTRAL_GENES, RIVAL_START } from '@civilarium/content/rival';
import { campaignRulesHash, rivalRulesHash, rulesHash } from './rules.ts';
import { land } from './campaign.ts';
import { applyPolicies, marketDay } from './market.ts';
import { hasCurrency, payWages, planBudgets } from './money.ts';
import { dailyOutput } from './production.ts';
import { advanceResearch, makeKnowledge } from './research.ts';
import { fromSeams, openSeams, seamLeft } from './seams.ts';
import { planCommand } from './projects.ts';
import { routeBetween } from './routes.ts';
import { population, settleFounders, settleHousehold } from './people.ts';
import { laborAt, shiftLabor } from './skill.ts';
import { fillJobs, freeHands, shiftsAt } from './staffing.ts';
import { createWorld } from './world.ts';

const GOODS: readonly Good[] = ['food', 'water', 'wood', 'stone'];
const NEEDS = ['food', 'water'] as const;

export const beds = (world: WorldView): number => world.buildings.filter((b) => b.type === 'house').length * BEDS_PER_HOUSE;

/** A world at day 1 with the founders, their buildings and their stock (GDD section 02). */
/** The share key of the village upriver; every building's ID is 1 or more. */
const RIVAL_ASK = 0;

/**
 * `rival` starts a rival game (Phase 8 decision 1): the same island, with the village upriver sharing the aquifer.
 * `founding` starts a campaign's later settlement among the earlier one's ruins (Phase 9 decision 1).
 */
export function createVillage(seed: string, options: { readonly rival?: boolean; readonly founding?: Founding } = {}): World {
  const world = createWorld(seed, options.rival ? rivalRulesHash : options.founding ? campaignRulesHash : rulesHash);
  if (options.rival) {
    world.rival = {
      waterRequest: RIVAL_START.waterRequest, choice: 'conserve', inForce: { mine: 'conserve', theirs: 'conserve' }, reviews: [],
      trust: { mine: COOPERATION.trustStart, theirs: COOPERATION.trustStart },
      state: {
        people: RIVAL_START.people, food: RIVAL_START.food, wealth: 0, knowledge: 0, happiness: 1000,
        environment: Math.floor((AQUIFER.opening * 1000) / AQUIFER.capacity), waterGot: 0, genes: NEUTRAL_GENES,
      },
      pool: [], searches: [], pending: null,
    };
    world.development = { zoned: [], proposals: [], lastDraws: [] };
  }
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
  // After the founders, so a later settlement's starting village is the first's, ID for ID.
  if (options.founding) land(world, options.founding);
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

/** Sends on whatever waited for a route. Edge capacity (TDD M05) is not modelled: a known limit for 1.0 (Phase 9 Task 10). */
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
  const worked = world.buildings.filter((b) => b.type === 'farm' && laborAt(world, b) > 0).map((b) => b.id);
  const watered = irrigate(world, worked, multiply(dailyNeed.water, population(world)));
  const boosts = runWorkshops(world);
  // First every building's day under M02, then each renewable stock shared among the buildings that ask of it.
  const days = world.buildings.map((building) => {
    const base = recipeOf(building.type);
    if (!base) return null;
    const recipe = recipeIn(world, base);
    const labor = laborAt(world, building);
    const bonus = bonusAt(world, building.type, recipe, building.tileId) + (watered.has(building.id) ? EFFECTS.irrigationBonus : 0);
    if (recipe.seam && labor > 0) openSeams(world, building);
    const seam = recipe.seam ? seamLeft(world, building.id) : null;
    // A workshop's boost and an event's share both scale A (Phase 5 Task 6).
    const share = yieldShare(world, building);
    const boost = boosts.get(building.id);
    const made = dailyOutput(
      recipe, shiftsAt(world, building).length, day, building.remainder, labor,
      bonus, seam && seam.total > 0 ? seam.left / seam.total : seam ? 0 : 1,
      share === 1000 ? boost : Math.floor(((boost ?? 1000) * share) / 1000),
    );
    return { building, recipe, seam, made };
  });
  const granted = new Map<number, number>();
  let upriver = 0;
  for (const stock of stocksIn(world)) {
    // A camp without a permit asks for nothing (Phase 5 decision 6).
    const permitted = campsAllowed(world);
    const asking: { readonly id: number; readonly quantity: number }[] = days.flatMap((d) => (d?.recipe.stock === stock && d.made.quantity > 0 && (d.building.type !== 'lumberCamp' || permitted.has(d.building.id))
      ? [{ id: d.building.id, quantity: d.made.quantity }] : []));
    // Phase 8 decision 3: each side asks its need of the aquifer when it conserves and 150% of it when it extracts.
    // The wells' asks together are cut to the village's allowance in proportion, before the aquifer is shared.
    let rival = 0;
    if (stock === 'aquifer' && world.rival) {
      const { inForce, waterRequest } = world.rival;
      const allowance = (need: number, choice: WaterChoice) => (choice === 'extract' ? Math.floor((need * EXTRACT_SHARE) / 1000) : need);
      const cut = shareStock(allowance(multiply(dailyNeed.water, population(world)), inForce.mine), asking);
      for (const [i, ask] of asking.entries()) asking[i] = { id: ask.id, quantity: cut.get(ask.id) ?? 0 };
      rival = allowance(waterRequest, inForce.theirs);
    }
    if (rival > 0) asking.push({ id: RIVAL_ASK, quantity: rival });
    if (asking.length === 0) continue;
    // Phase 5 decision 2: the stock above its floor, as it stood when the day's settlement opened.
    const shares = shareStock(Math.max(0, stockLevel(world, stock) - stockFloor(world, stock)), asking);
    for (const ask of asking) {
      const got = shares.get(ask.id) ?? 0;
      if (ask.id === RIVAL_ASK) { upriver = got; continue; }
      granted.set(ask.id, got);
      if (got < ask.quantity) world.harvestShortfalls.push({ tick: world.tick, buildingId: ask.id as BuildingId, stock, quantity: milliunits(ask.quantity - got) });
    }
  }
  if (upriver > 0 && world.rival) world.rival.state = { ...world.rival.state, waterGot: world.rival.state.waterGot + upriver };
  if (upriver > 0) post(world, { causeId: 'rival:water', transfers: [{ source: stockAccount('aquifer'), destination: 'external:rival', commodity: 'water', quantity: milliunits(upriver) }] });
  world.buildings = world.buildings.map((building, index) => {
    const today = days[index];
    if (!today) return building;
    const { recipe, seam, made } = today;
    // M02's hard limit: a seam gives no more than it holds, and once it would, it gives the rest and carries nothing.
    // A stock that cannot meet a building's whole request limits it the same way.
    const unpermitted = building.type === 'lumberCamp' && !granted.has(building.id) && made.quantity > 0;
    const share = unpermitted ? 0 : granted.get(building.id);
    const { quantity, remainder } = seam && made.quantity >= seam.left ? { quantity: seam.left, remainder: 0 }
      : share !== undefined && share < made.quantity ? { quantity: milliunits(share), remainder: 0 } : made;
    const destination = deliveryStore(world, building);
    // The ledger takes only positive quantities, so an idle building posts nothing.
    if (quantity > 0) {
      post(world, {
        causeId: `building:${building.id}`,
        recipeId: building.type,
        transfers: seam
          ? fromSeams(world, building, quantity, destination)
          : [{ source: recipe.stock ? stockAccount(recipe.stock) : `external:${building.type}`, destination, commodity: recipe.commodity, quantity }],
      });
    }
    return { ...building, remainder };
  });
}

/**
 * Phase 4 decision 11: the output one worker's labor makes at a building, from M02's labor term alone. The building's
 * day is worked out with and without that worker's shifts, everything else held fixed: terrain, research and the
 * seam as they stand, and the day's irrigation and workshop boost, which are settled only as the day runs, held at
 * none in both. In thousandths of a unit a day; 0 where the building makes nothing or the worker has no shift.
 */
export function laborEffect(world: WorldView, building: Building, citizenId: number): number {
  const base = recipeOf(building.type);
  if (!base) return 0;
  const recipe = recipeIn(world, base);
  const day = dayOfTick(world.tick);
  const shifts = shiftsAt(world, building);
  const theirs = shifts.filter((s) => s.citizenId === citizenId);
  if (theirs.length === 0) return 0;
  const labor = laborAt(world, building);
  const without = labor - theirs.reduce((sum, s) => sum + shiftLabor(world, building, s), 0);
  const seam = recipe.seam ? seamLeft(world, building.id) : null;
  const resource = seam && seam.total > 0 ? seam.left / seam.total : seam ? 0 : 1;
  const bonus = bonusAt(world, building.type, recipe, building.tileId);
  const made = (workers: number, worked: number) => dailyOutput(recipe, workers, day, 0, worked, bonus, resource).quantity;
  return made(shifts.length, labor) - made(shifts.length - theirs.length, without);
}

/** Fallen branches and driftwood, so construction can always restart (TDD section 05). Judged before the day's output arrives. */
function gatherDriftwood(world: World): void {
  const quantity = multiply(driftwood.perAdult, freeHands(world));
  if (balance(world, HALL, 'wood') >= driftwood.below || quantity === 0) return;
  post(world, { causeId: 'driftwood', transfers: [{ source: 'external:driftwood', destination: HALL, commodity: 'wood', quantity }] });
}

/**
 * Everyone eats and drinks from public stores. Need the stores cannot meet is recorded, not carried as debt, and so
 * is the part the ration holds back. After Currency the market feeds everyone instead, so only water is shared here.
 */
function consume(world: World): void {
  const transfers: Transfer[] = [];
  for (const commodity of NEEDS) {
    if (commodity === 'food' && hasCurrency(world)) continue;
    const need = multiply(dailyNeed[commodity], population(world));
    const eaten = commodity === 'food' ? Math.floor((need * world.policy.rationPercent) / 100) : need;
    const quantity = milliunits(Math.min(eaten, balance(world, HALL, commodity)));
    if (quantity > 0) transfers.push({ source: HALL, destination: 'external:consumed', commodity, quantity });
    if (quantity < need) world.shortages.push({ tick: world.tick, commodity, quantity: milliunits(need - quantity) });
  }
  if (transfers.length > 0) post(world, { causeId: 'daily-needs', transfers });
}

/** TDD section 03 puts waste after consumption, so a full store still keeps what is left once everyone has eaten. */
function discardOverflow(world: World): void {
  const transfers = GOODS.flatMap((commodity): Transfer[] => {
    const over = balance(world, HALL, commodity) - capacityOf(world, commodity);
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
  expireEffects(world);
  applyPolicies(world);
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
    const opening = openingLevels(world);
    workOnProject(world);
    gatherDriftwood(world);
    produce(world);
    makeKnowledge(world);
    advanceResearch(world);
    deliverWaiting(world);
    if (hasCurrency(world)) marketDay(world);
    consume(world);
    payWages(world);
    discardOverflow(world);
    // TDD section 02, after settlement: renewable stocks from the opening ecology buffer.
    regrow(world, opening);
  },
  monthClose: (world) => {
    arrive(world);
    planBudgets(world);
  },
};

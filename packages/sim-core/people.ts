import { ADULT_AGE, ARRIVAL_NAMES, ARRIVING_HOUSEHOLD, BEDS_PER_HOUSE, DAYS_PER_YEAR, FOUNDER_COINS, FOUNDERS } from '@civilarium/content';
import type { Founder } from '@civilarium/content';
import { allocateId, BENEFITS, coins, dayOfTick, gameDay, milliunits, permille, TRADES, units } from '@civilarium/contracts';
import type {
  Benefit, Building, BuildingId, Citizen, CitizenId, GameDay, Household, HouseholdId, Id, Permille, StoreAccount, Tick, Trade, Transfer,
  World, WorldView,
} from '@civilarium/contracts';
import { openStore, post } from './ledger.ts';

// Reads of the citizen records, and the founding and arrival of households. Phase 2 decision 11 keeps these Phase 1
// rules in sim-core; the people models that are new in Phase 2 belong to sim-systems.

export const livingCitizens = (world: WorldView): readonly Citizen[] => world.citizens.filter((c) => c.status === 'living');
export const population = (world: WorldView): number => livingCitizens(world).length;

export const ageInYears = (citizen: Citizen, day: GameDay): number => Math.floor((day - citizen.birthDay) / DAYS_PER_YEAR);
/** Phase 2 decision 5: adulthood at 16. */
export const isAdult = (citizen: Citizen, day: GameDay): boolean => ageInYears(citizen, day) >= ADULT_AGE;

/** Living adults today, in ID order. */
export const adults = (world: WorldView): readonly Citizen[] =>
  livingCitizens(world).filter((c) => isAdult(c, dayOfTick(world.tick)));
/** Adults with no job and no course. The crew works at the hall, so it counts as employed even with nothing to build. */
export const idleAdults = (world: WorldView): readonly Citizen[] => adults(world).filter((c) => c.workplaceId === null && c.study === null);

/** M15: ill until the tick their illness ends, and home until then. */
export const isSick = (citizen: Citizen, at: Tick): boolean => citizen.illnessUntil !== null && at < citizen.illnessUntil;
/** Idle adults well enough to take a job or cover one, in ID order. */
export const healthyIdleAdults = (world: WorldView): readonly Citizen[] => idleAdults(world).filter((c) => !isSick(c, world.tick));

/** Beds in a house not taken by a living resident. */
export const freeBeds = (world: WorldView, house: Building): number =>
  BEDS_PER_HOUSE - livingCitizens(world).filter((c) => c.homeId === house.id).length;

const walletOf = (citizenId: CitizenId): StoreAccount => `store:wallet:${citizenId}`;
const inventoryOf = (householdId: HouseholdId): StoreAccount => `store:household:${householdId}`;

const sameIn = <K extends string>(keys: readonly K[], value: number): Record<K, Permille> =>
  Object.fromEntries(keys.map((key) => [key, permille(value)])) as Record<K, Permille>;

/** Birth day of someone `age` whole years old today, whose next birthday is `daysToBirthday` days away. */
const bornOn = (today: number, age: number, daysToBirthday: number): number => today + daysToBirthday - DAYS_PER_YEAR * (age + 1);

interface Newcomer {
  readonly name: string;
  readonly birthDay: number;
  readonly parentIds: readonly CitizenId[];
  readonly workplaceId: BuildingId | null;
  readonly skill: Record<Trade, Permille>;
  readonly weights: Record<Benefit, number>;
}

function newCitizen(id: CitizenId, householdId: HouseholdId, homeId: BuildingId, person: Newcomer): Citizen {
  return {
    id, name: person.name, birthDay: person.birthDay, householdId, parentIds: person.parentIds, homeId, workplaceId: person.workplaceId,
    // Phase 2 decision 4: founders start at full ramp, at work since day 1.
    skill: person.skill, education: 0, graduated: [], study: null, ramp: permille(1000), hiredDay: person.workplaceId === null ? null : gameDay(1), illnessUntil: null,
    weights: Object.fromEntries(BENEFITS.map((b) => [b, permille(person.weights[b])])) as Record<Benefit, Permille>,
    deficits: { food: milliunits(0), water: milliunits(0) }, walletId: walletOf(id), status: 'living', path: [], lastChoiceTick: null,
  };
}

function newHousehold(world: World, id: HouseholdId, memberIds: readonly CitizenId[], dwellingId: BuildingId): Household {
  openStore(world, inventoryOf(id));
  return {
    id, memberIds: [...memberIds].sort((a, b) => a - b), dwellingId, budget: coins(0), inventoryId: inventoryOf(id),
    monthlyConsumption: { food: units(0), water: units(0), wood: units(0), stone: units(0) },
  };
}

function next<T extends Id<string>>(world: World): T {
  const { id, cursor } = allocateId<T>(world.nextId);
  world.nextId = cursor;
  return id;
}

/** Opens each newcomer's wallet and pays in the coins the adults bring, from one named outside source. */
function openWallets(world: World, citizens: readonly Citizen[], source: `external:${string}`, perAdult: number, causeId: string): void {
  for (const c of citizens) openStore(world, c.walletId);
  const day = dayOfTick(world.tick);
  const transfers = citizens.filter((c) => isAdult(c, day))
    .map((c): Transfer => ({ source, destination: c.walletId, commodity: 'coins', quantity: coins(perAdult) }));
  if (transfers.length > 0) post(world, { causeId, transfers });
}

/** Lists each worker at their workplace, keeping the lists sorted. */
function assign(world: World, citizens: readonly Citizen[]): void {
  world.buildings = world.buildings.map((b) => {
    const added = citizens.filter((c) => c.workplaceId === b.id).map((c) => c.id);
    return added.length === 0 ? b : { ...b, assignedIds: [...b.assignedIds, ...added].sort((x, y) => x - y) };
  });
}

/** The approved twenty (docs/Civilarium_Founders.md), housed and at work on day 1. Households take IDs first. */
export function settleFounders(world: World): void {
  const houses = world.buildings.filter((b) => b.type === 'house');
  const workplace = (job: Founder['job']): BuildingId | null => {
    if (job === null) return null;
    const found = world.buildings.find((b) => b.type === (job === 'crew' ? 'hall' : job));
    if (!found) throw new Error(`no ${job} for a founder`);
    return found.id;
  };
  const names = [...new Set(FOUNDERS.map((f) => f.household))];
  const householdIds = new Map(names.map((name) => [name, next<HouseholdId>(world)]));
  const citizenIds = new Map(FOUNDERS.map((f) => [f.name, next<CitizenId>(world)]));
  const idOf = <T>(map: ReadonlyMap<string, T>, key: string): T => {
    const found = map.get(key);
    if (found === undefined) throw new Error(`unknown founder ${key}`);
    return found;
  };
  const homeOf = (f: Founder): BuildingId => {
    const house = houses[f.house];
    if (!house) throw new Error(`no house ${f.house}`);
    return house.id;
  };
  const citizens = FOUNDERS.map((f) => newCitizen(idOf(citizenIds, f.name), idOf(householdIds, f.household), homeOf(f), {
    name: f.name,
    birthDay: bornOn(1, f.age, f.birthday - 1),
    parentIds: f.parents.map((p) => idOf(citizenIds, p)).sort((a, b) => a - b),
    workplaceId: workplace(f.job),
    skill: { ...sameIn(TRADES, 1000), farming: permille(f.farming ?? 1000) },
    weights: f.weights,
  }));
  world.citizens.push(...citizens);
  for (const name of names) {
    const members = FOUNDERS.filter((f) => f.household === name);
    const [first] = members;
    if (!first) continue;
    world.households.push(newHousehold(world, idOf(householdIds, name), members.map((f) => idOf(citizenIds, f.name)), homeOf(first)));
  }
  assign(world, citizens);
  openWallets(world, citizens, 'external:founders', FOUNDER_COINS, 'founders-coins');
}

/** The name of the nth newcomer after the founders, from 0. */
function newcomerName(n: number): string {
  const name = ARRIVAL_NAMES[n % ARRIVAL_NAMES.length] ?? 'Newcomer';
  const round = Math.floor(n / ARRIVAL_NAMES.length);
  return round === 0 ? name : `${name} ${round + 1}`;
}

/**
 * Settles one household in the first house, in ID order, with a bed for each member. The Phase 1 harness's fixed
 * arrivals use it, and M13 migration settles its households through it too. Returns false, changing nothing, when no house has room.
 */
export function settleHousehold(world: World, size: { readonly adults: number; readonly children: number }): boolean {
  const total = size.adults + size.children;
  const house = world.buildings.find((b) => b.type === 'house' && freeBeds(world, b) >= total);
  if (!house) return false;
  const today = dayOfTick(world.tick);
  const householdId = next<HouseholdId>(world);
  const adultIds = Array.from({ length: size.adults }, () => next<CitizenId>(world));
  const childIds = Array.from({ length: size.children }, () => next<CitizenId>(world));
  let joined = world.citizens.length - FOUNDERS.length;
  const person = (age: number, parentIds: readonly CitizenId[]): Newcomer => ({
    name: newcomerName(joined++),
    birthDay: bornOn(today, age, DAYS_PER_YEAR), parentIds, workplaceId: null, skill: sameIn(TRADES, 1000), weights: ARRIVING_HOUSEHOLD.weights,
  });
  const citizens = [
    ...adultIds.map((id) => newCitizen(id, householdId, house.id, person(ARRIVING_HOUSEHOLD.adultAge, []))),
    ...childIds.map((id) => newCitizen(id, householdId, house.id, person(ARRIVING_HOUSEHOLD.childAge, adultIds))),
  ];
  world.citizens.push(...citizens);
  world.households.push(newHousehold(world, householdId, [...adultIds, ...childIds], house.id));
  openWallets(world, citizens, 'external:arrivals', ARRIVING_HOUSEHOLD.coins, 'arrival-coins');
  return true;
}

/**
 * A child is born into a household, in its house, if a bed is still free there; returns them, or null. Newborns
 * take the arrivals' even weights; no document gives them their own (a known limit for 1.0).
 */
export function bear(world: World, householdId: HouseholdId, parentIds: readonly CitizenId[]): Citizen | null {
  const household = world.households.find((h) => h.id === householdId);
  const house = world.buildings.find((b) => b.id === household?.dwellingId && b.type === 'house');
  if (!household || !house || freeBeds(world, house) < 1) return null;
  const id = next<CitizenId>(world);
  const baby = newCitizen(id, householdId, house.id, {
    name: newcomerName(world.citizens.length - FOUNDERS.length), birthDay: dayOfTick(world.tick),
    parentIds: [...parentIds].sort((a, b) => a - b), workplaceId: null, skill: sameIn(TRADES, 1000), weights: ARRIVING_HOUSEHOLD.weights,
  });
  world.citizens.push(baby);
  world.households = world.households.map((h) => (h.id === householdId ? { ...h, memberIds: [...h.memberIds, id].sort((a, b) => a - b) } : h));
  openStore(world, baby.walletId);
  return baby;
}

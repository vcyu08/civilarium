import { BENEFITS, TRADES, id, milliunits, permille, units } from '@civilarium/contracts';
import type { BuildingId, Citizen, CitizenId, Household, HouseholdId, IdCursor, World } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';

const fill = <K extends string>(keys: readonly K[], value: number) =>
  Object.fromEntries(keys.map((key) => [key, permille(value)])) as Record<K, ReturnType<typeof permille>>;

export function citizen(citizenId: number, householdId: number, homeId: BuildingId, change: Partial<Citizen> = {}): Citizen {
  return {
    id: id<CitizenId>(citizenId), birthDay: -30 * 360, householdId: id<HouseholdId>(householdId), parentIds: [],
    homeId, workplaceId: null, skill: fill(TRADES, 1000), education: 0, ramp: permille(1000), illnessUntil: null,
    weights: fill(BENEFITS, 200), deficits: { food: milliunits(0), water: milliunits(0) },
    walletId: `store:wallet-${citizenId}`, status: 'living', path: [], lastChoiceTick: null, ...change,
  };
}

/**
 * Aurel with one household of a farmer and a child in the first house. The farmer is listed at the farm.
 * Their IDs follow the tiles and buildings, as allocation would give them.
 */
export function family(): World {
  const world = createVillage('aurel');
  const house = world.buildings.find((b) => b.type === 'house');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!house || !farm) throw new Error('Aurel has a house and a farm');
  const [homeId, parent, child, householdId] = [house.id, world.nextId, world.nextId + 1, world.nextId + 2];
  world.nextId = id<IdCursor>(world.nextId + 3);
  world.citizens.push(
    citizen(parent, householdId, homeId, { workplaceId: farm.id }),
    citizen(child, householdId, homeId, { birthDay: -8 * 360, parentIds: [id<CitizenId>(parent)] }),
  );
  const household: Household = {
    id: id<HouseholdId>(householdId), memberIds: [id<CitizenId>(parent), id<CitizenId>(child)], dwellingId: homeId,
    budget: 0 as Household['budget'], inventoryId: `store:household-${householdId}`,
    monthlyConsumption: { food: units(0), water: units(0), wood: units(0), stone: units(0) },
  };
  world.households.push(household);
  world.buildings = world.buildings.map((b) => (b.id === farm.id ? { ...b, assignedIds: [id<CitizenId>(parent)] } : b));
  for (const account of [`store:wallet-${parent}`, `store:wallet-${child}`, household.inventoryId] as const) {
    world.accounts[account] = { food: units(0), water: units(0), wood: units(0), stone: units(0), coins: 0 as Household['budget'] };
  }
  return world;
}

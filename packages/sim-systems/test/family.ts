import { BENEFITS, TRADES, id, milliunits, permille } from '@civilarium/contracts';
import type { BuildingId, Citizen, CitizenId, HouseholdId, World } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';

const fill = <K extends string>(keys: readonly K[], value: number) =>
  Object.fromEntries(keys.map((key) => [key, permille(value)])) as Record<K, ReturnType<typeof permille>>;

export function citizen(citizenId: number, householdId: number, homeId: BuildingId, change: Partial<Citizen> = {}): Citizen {
  return {
    id: id<CitizenId>(citizenId), name: `Citizen ${citizenId}`, birthDay: -30 * 360, householdId: id<HouseholdId>(householdId), parentIds: [],
    homeId, workplaceId: null, skill: fill(TRADES, 1000), education: 0, graduated: [], study: null, ramp: permille(1000), illnessUntil: null,
    weights: fill(BENEFITS, 200), deficits: { food: milliunits(0), water: milliunits(0) },
    walletId: `store:wallet:${citizenId}`, status: 'living', path: [], lastChoiceTick: null, hiredDay: null, ...change,
  };
}

/** Aurel with its founders. The first citizen is Elara, who works at the farm; the sixteenth is her daughter Mira. */
export const family = (): World => createVillage('aurel');
export const MIRA = 15;

import { centicoins, dayOfTick } from '@civilarium/contracts';
import type { CitizenId, StoreAccount, Transfer, World } from '@civilarium/contracts';
import { balance, HALL, hasCurrency, isAdult, livingCitizens, post, TREASURY } from '@civilarium/sim-core';
import { record } from './events.ts';

/** The limits of M01's K = min(F/f, W/w, H), in the order a death records them (1, 2, 3). */
export const CROWDING_LIMITS = ['food', 'water', 'beds'] as const;
export type CrowdingLimit = (typeof CROWDING_LIMITS)[number];
/** Why a death came: illness, M01's baseline hazard, or a hazard raised by more people than a limit supports. */
export type DeathCause = 'illness' | 'hazard' | CrowdingLimit;

/**
 * Phase 4 decision 4, inheritance: the wallet goes to the household's other living adults in equal shares, the
 * hundredths left over one each from the lowest ID; with no adult, to the youngest member (lowest ID among the same
 * birth day); with nobody, to the treasury, or the hall before Currency. Logged as `inheritance:<citizen>`.
 */
function inherit(world: World, citizenId: CitizenId): void {
  const dead = world.citizens.find((c) => c.id === citizenId);
  if (!dead) return;
  const held = balance(world, dead.walletId, 'coins');
  if (held === 0) return;
  const day = dayOfTick(world.tick);
  const others = livingCitizens(world)
    .filter((c) => c.id !== citizenId && c.householdId === dead.householdId)
    .sort((a, b) => a.id - b.id);
  const adults = others.filter((c) => isAdult(c, day));
  const youngest = [...others].sort((a, b) => b.birthDay - a.birthDay || a.id - b.id).slice(0, 1);
  const heirs: StoreAccount[] = adults.length > 0 ? adults.map((c) => c.walletId)
    : youngest.length > 0 ? youngest.map((c) => c.walletId)
    : [hasCurrency(world) && world.accounts[TREASURY] ? TREASURY : HALL];
  const share = Math.floor(held / heirs.length);
  const left = held - share * heirs.length;
  const transfers = heirs.flatMap((destination, i): Transfer[] => {
    const quantity = share + (i < left ? 1 : 0);
    return quantity > 0 ? [{ source: dead.walletId, destination, commodity: 'coins', quantity: centicoins(quantity) }] : [];
  });
  post(world, { causeId: `inheritance:${citizenId}`, transfers });
}

/**
 * A citizen dies: their wallet passes to their heirs, then they leave their home, job and household, but stay in the
 * records, so family links survive (M01).
 */
export function die(world: World, citizenId: CitizenId, cause: DeathCause = 'hazard'): void {
  inherit(world, citizenId);
  const home = world.citizens.find((c) => c.id === citizenId)?.homeId ?? null;
  // Civilarium 1.1 decision 2: the cause is recorded so the game can say it. `crowded` is 0, or 1 to 3 for the limit
  // of K that the people outgrew: food, water or beds.
  const crowded = cause === 'illness' || cause === 'hazard' ? 0 : CROWDING_LIMITS.indexOf(cause) + 1;
  record(world, 'death', [citizenId], { location: home, measurements: { illness: cause === 'illness' ? 1 : 0, crowded } });
  world.citizens = world.citizens.map((c) => (c.id === citizenId
    ? { ...c, status: 'dead', homeId: null, workplaceId: null, hiredDay: null, illnessUntil: null, path: [] }
    : c));
  world.households = world.households.map((h) => ({ ...h, memberIds: h.memberIds.filter((m) => m !== citizenId) }));
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => m !== citizenId) }));
}

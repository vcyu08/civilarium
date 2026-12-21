import type { CitizenId, World } from '@civilarium/contracts';
import { record } from './events.ts';

/**
 * A citizen dies: they leave their home, job and household, but stay in the records, so family links survive
 * (M01). PHASE-4: what is in their wallet stays there until inheritance exists.
 */
export function die(world: World, citizenId: CitizenId, cause: 'illness' | 'hazard' = 'hazard'): void {
  const home = world.citizens.find((c) => c.id === citizenId)?.homeId ?? null;
  record(world, 'death', [citizenId], { location: home, measurements: { illness: cause === 'illness' ? 1 : 0 } });
  world.citizens = world.citizens.map((c) => (c.id === citizenId
    ? { ...c, status: 'dead', homeId: null, workplaceId: null, hiredDay: null, illnessUntil: null, path: [] }
    : c));
  world.households = world.households.map((h) => ({ ...h, memberIds: h.memberIds.filter((m) => m !== citizenId) }));
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => m !== citizenId) }));
}

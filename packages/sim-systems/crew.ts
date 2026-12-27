import type { World } from '@civilarium/contracts';
import { crewStandsDown, healthyIdleAdults, seatsIn } from '@civilarium/sim-core';

/** The workplaces that bring in food or water. */
const STAPLE_WORK = new Set(['farm', 'dock', 'well']);

/**
 * Civilarium 1.3 decision 2, as amended: at dawn, while the crew stands down, as many of the crew leave the hall as
 * there are farm, dock and well places that the village's healthy job seekers cannot fill. They leave as when the
 * village offers fewer places (Phase 2 decision 9), the latest hired first, then the highest ID, and choose again the
 * same dawn. Having no job, they pay no switching cost. The player's own places setting is left as it is (decision 3).
 */
export function standDown(world: World): void {
  if (!crewStandsDown(world)) return;
  const open = world.buildings
    .filter((b) => STAPLE_WORK.has(b.type))
    .reduce((sum, b) => sum + Math.max(0, seatsIn(world, b) - b.assignedIds.length), 0);
  const wanted = open - healthyIdleAdults(world).length;
  if (wanted <= 0) return;
  const hired = (id: number): number => world.citizens.find((c) => c.id === id)?.hiredDay ?? 0;
  const crew = world.buildings.filter((b) => b.type === 'hall').flatMap((b) => b.assignedIds);
  const leaving = new Set([...crew].sort((a, b) => hired(b) - hired(a) || b - a).slice(0, wanted));
  if (leaving.size === 0) return;
  world.buildings = world.buildings.map((b) => (b.type === 'hall' ? { ...b, assignedIds: b.assignedIds.filter((id) => !leaving.has(id)) } : b));
  world.citizens = world.citizens.map((c) => (leaving.has(c.id) ? { ...c, workplaceId: null, hiredDay: null } : c));
}

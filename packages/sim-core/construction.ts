import { allocateId } from '@civilarium/contracts';
import type { BuildingId, Project, World } from '@civilarium/contracts';
import { addEdge } from './edges.ts';
import { crewSize } from './staffing.ts';
import { beginWork, touchTarget } from './projects.ts';

/** Dawn: opens a finished building, path or bridge, then starts the next project. Only the first project is ever active. */
export function updateConstruction(world: World): void {
  const done = world.queue[0];
  if (done?.state === 'active' && done.crewDays === 0) {
    if ('edge' in done) addEdge(world, done.edge);
    else {
      const { id, cursor } = allocateId<BuildingId>(world.nextId);
      world.nextId = cursor;
      world.buildings.push({ id, type: done.type, tileId: done.tileId, assignedIds: [], remainder: 0 });
    }
    world.queue = world.queue.slice(1);
    touchTarget(world, done);
  }
  const next = world.queue[0];
  if (next?.state === 'queued' && crewSize(world) > 0) beginWork(world, next.id);
}

/** Day close: each crew member does one crew-day, so three workers take a third longer than four (GDD section 03). */
export function workOnProject(world: World): void {
  world.queue = world.queue.map((p): Project =>
    (p.state === 'active' ? { ...p, crewDays: Math.max(0, p.crewDays - crewSize(world)) } : p));
}

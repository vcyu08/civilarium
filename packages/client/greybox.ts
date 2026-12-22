import type { Command, TileId, WorldView } from '@civilarium/contracts';
import { judge } from '@civilarium/runtime/messages';
import type { CommandContent } from '@civilarium/runtime/messages';
import { pairKey } from './layout.ts';

// PHASE-2 greybox build only (GDD section 08): opened with ?greybox, the island starts with Tools and Writing known
// (Phase 3 decision 10 put the school behind Writing again), and queues one path and a school, as a
// player might, so a newcomer who builds nothing still sees Elara leave the farm. It then leaves the player alone.

export const isGreybox = (search: string): boolean => new URLSearchParams(search).has('greybox');
/** Phase 8 decision 1: `?rival` starts a game with the village upriver. */
export const isRival = (search: string): boolean => new URLSearchParams(search).has('rival');

const asCommand = (world: WorldView, content: CommandContent): Command => ({ ...content, seq: world.lastSequence + 1, tick: world.tick }) as Command;

/** The next command the greybox island sends, or null when it waits or is done. */
export function greyboxStep(world: WorldView): CommandContent | null {
  if (world.buildings.some((b) => b.type === 'school') || world.queue.some((p) => p.type === 'school' || p.type === 'path')) return null;
  const school = (tileId: TileId): CommandContent =>
    ({ type: 'PlaceBuilding', recipe: 'school', tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0 });
  const ready = world.map.tiles.find((t) => judge(world, asCommand(world, school(t.id))).ok);
  if (ready) return school(ready.id);
  // A school is refused for want of a path only once the cell is free and its ground allows one.
  const reached = [...new Set(world.edges.flatMap((e) => e.endpoints))].sort((a, b) => a - b);
  for (const from of reached) {
    for (const to of world.map.tiles[from - 1]?.neighbors ?? []) {
      if (to === null) continue;
      const verdict = judge(world, asCommand(world, school(to)));
      if (verdict.ok || verdict.reason !== 'no-path-access') continue;
      const path: CommandContent = { type: 'PlacePath', edge: [from, to], edgeRevision: world.edgeRevisions[pairKey([from, to])] ?? 0 };
      if (judge(world, asCommand(world, path)).ok) return path;
    }
  }
  return null;
}

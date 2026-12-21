import type { BuildableType, CancelProject, Command, PlaceBuilding, ProjectId, TileId, World } from '@civilarium/contracts';
import { applyCommand } from '../clock.ts';
import { addEdge } from '../edges.ts';
import { tileIdAt, tilePair } from '../hex.ts';
import { projectRevision } from '../projects.ts';
import { createVillage, villageRules } from '../village.ts';

export const at = (q: number, r: number): TileId => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};
export const inland = at(0, 2);
export const coast = at(0, 5);

/** Aurel with a path from the well to the south coast, and any extra paths. */
export function village(...extra: readonly (readonly [TileId, TileId])[]): World {
  const world = createVillage('aurel');
  const south = [1, 2, 3, 4].map((r) => [at(0, r), at(0, r + 1)] as const);
  for (const [a, b] of [...south, ...extra]) addEdge(world, tilePair(a, b));
  return world;
}

export const revisionOf = (world: World, tileId: TileId): number => world.tileRevisions[tileId - 1] ?? -1;
export const place = (world: World, recipe: BuildableType, tileId: TileId, change: Partial<PlaceBuilding> = {}): PlaceBuilding => ({
  type: 'PlaceBuilding', seq: world.lastSequence + 1, tick: world.tick, tileId, tileRevision: revisionOf(world, tileId), recipe, ...change,
});
export const cancel = (world: World, queueId: ProjectId, change: Partial<CancelProject> = {}): CancelProject => {
  const project = world.queue.find((p) => p.id === queueId);
  return {
    type: 'CancelProject', seq: world.lastSequence + 1, tick: world.tick, queueId,
    targetRevision: project ? projectRevision(world, project) : 0, ...change,
  };
};
export const send = (world: World, command: Command) => applyCommand(world, command, villageRules);
export function placed(world: World, recipe: BuildableType, tileId: TileId): ProjectId {
  const outcome = send(world, place(world, recipe, tileId));
  if (!outcome.ok || outcome.queueId === undefined) throw new Error(`not placed: ${JSON.stringify(outcome)}`);
  return outcome.queueId;
}

/** Takes citizens off the island, out of their household and job, so a test can set how many people there are. */
export function depart(world: World, ids: readonly number[]): void {
  const leaving = new Set(ids);
  world.citizens = world.citizens.map((c) => (leaving.has(c.id) ? { ...c, status: 'departed', homeId: null, workplaceId: null } : c));
  world.households = world.households.map((h) => ({ ...h, memberIds: h.memberIds.filter((m) => !leaving.has(m)) }));
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => !leaving.has(m)) }));
}

export const workersAt = (world: World, type: string): readonly number[] =>
  world.buildings.find((b) => b.type === type)?.assignedIds ?? [];

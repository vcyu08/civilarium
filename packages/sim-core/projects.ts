import { facilities } from '@civilarium/content';
import { allocateId, milliunits } from '@civilarium/contracts';
import type {
  Account, BuildableType, CancelProject, Command, CommandRefusal, Milliunits, MoveProject, PlaceBuilding, Project, ProjectId, TileId,
  Transfer, World, WorldView,
} from '@civilarium/contracts';
import { HALL, RESERVED } from './accounts.ts';
import type { Plan } from './clock.ts';
import { post } from './ledger.ts';
import { edgeSet, reach } from './reach.ts';
import { placementRules } from './sites.ts';

const MATERIALS = ['wood', 'stone'] as const;

const refuse = (reason: CommandRefusal): Plan<CommandRefusal> => ({ ok: false, reason });

/** Moves a project's materials, or the part of them that `share` returns. Costs of zero are left out. */
function materials(type: BuildableType, source: Account, destination: Account, share = (cost: Milliunits) => cost): Transfer[] {
  return MATERIALS.map((commodity) => ({ source, destination, commodity, quantity: share(facilities[type][commodity]) }))
    .filter((transfer) => transfer.quantity > 0);
}

/** Half a cost, rounded down to whole units: costs are whole, so half of 1 wood is nothing (GDD section 03). */
const half = (cost: Milliunits): Milliunits => milliunits(Math.floor(cost / 2000) * 1000);

/** Marks a change to what stands or is planned on a cell, which makes commands drawn up before it stale. */
export function touchTile(world: World, tileId: TileId): void {
  world.tileRevisions[tileId - 1] = (world.tileRevisions[tileId - 1] ?? 0) + 1;
}

/** Settlers walk only on built paths, so a site needs an unbroken one from the hall. */
function hasPathAccess(world: WorldView, tileId: TileId): boolean {
  const hall = world.buildings.find((b) => b.type === 'hall');
  if (!hall) return false;
  const paths = edgeSet(world.map.paths);
  return reach(world.map.tiles, hall.tileId, (edge) => paths.has(edge)).has(tileId);
}

/** Checks technology, terrain and path access; the ledger checks the cost when it posts (TDD section 01). */
function planPlacement(world: WorldView, { seq, recipe, tileId, tileRevision }: PlaceBuilding): Plan<CommandRefusal> {
  // The type rules these out, but a command can arrive from a message or a save.
  if (!Object.hasOwn(facilities, recipe)) return refuse('unknown-recipe');
  // PHASE-3: research unlocks these.
  if (facilities[recipe].technology !== undefined) return refuse('needs-technology');
  const tile = world.map.tiles[tileId - 1];
  if (!tile) return refuse('unknown-tile');
  if (world.tileRevisions[tileId - 1] !== tileRevision) return refuse('stale-tile');
  if ([...world.buildings, ...world.queue].some((b) => b.tileId === tileId)) return refuse('occupied');
  if (!placementRules(world.map.tiles, world.map.river)[recipe](tile)) return refuse('wrong-terrain');
  if (!hasPathAccess(world, tileId)) return refuse('no-path-access');
  return {
    ok: true,
    causeId: `command:${seq}`,
    transfers: materials(recipe, HALL, RESERVED),
    commit: (next) => {
      const { id, cursor } = allocateId<ProjectId>(next.nextId);
      next.nextId = cursor;
      next.queue.push({ id, type: recipe, tileId, state: 'queued', crewDays: facilities[recipe].crewDays });
      touchTile(next, tileId);
      return id;
    },
  };
}

/** A full refund while queued, half once work has begun (GDD section 03). */
function planCancel(world: WorldView, { seq, queueId, tileRevision }: CancelProject): Plan<CommandRefusal> {
  const project = world.queue.find((p) => p.id === queueId);
  if (!project) return refuse('unknown-project');
  if (world.tileRevisions[project.tileId - 1] !== tileRevision) return refuse('stale-tile');
  return {
    ok: true,
    causeId: `command:${seq}`,
    // Active work has already sent its materials out of the stores, so salvage comes back from there.
    transfers: project.state === 'queued'
      ? materials(project.type, RESERVED, HALL)
      : materials(project.type, 'external:construction', HALL, half),
    commit: (next) => {
      next.queue = next.queue.filter((p) => p.id !== queueId);
      touchTile(next, project.tileId);
      return undefined;
    },
  };
}

/** The queue can be reordered until work starts (GDD section 03), so nothing moves the active project or passes it. */
function planMove(world: WorldView, { seq, queueId, before, tileRevision }: MoveProject): Plan<CommandRefusal> {
  const project = world.queue.find((p) => p.id === queueId);
  const target = world.queue.find((p) => p.id === before);
  if (!project || (before !== null && !target)) return refuse('unknown-project');
  if (world.tileRevisions[project.tileId - 1] !== tileRevision) return refuse('stale-tile');
  if (project.state === 'active' || target?.state === 'active') return refuse('already-started');
  return {
    ok: true,
    causeId: `command:${seq}`,
    transfers: [],
    commit: (next) => {
      if (before !== queueId) {
        const others = next.queue.filter((p) => p.id !== queueId);
        const at = before === null ? others.length : others.findIndex((p) => p.id === before);
        next.queue = [...others.slice(0, at), project, ...others.slice(at)];
      }
      return undefined;
    },
  };
}

export function planCommand(world: WorldView, command: Command): Plan<CommandRefusal> {
  switch (command.type) {
    case 'PlaceBuilding': return planPlacement(world, command);
    case 'CancelProject': return planCancel(world, command);
    case 'MoveProject': return planMove(world, command);
  }
}

/** Uses up a queued project's materials and makes it active. The crew decides when. */
export function beginWork(world: World, queueId: ProjectId): void {
  const project = world.queue.find((p) => p.id === queueId);
  if (!project) throw new Error(`project ${queueId} is not in the queue`);
  if (project.state === 'active') throw new Error(`project ${queueId} has already started`);
  const posted = post(world, { causeId: `project:${queueId}`, transfers: materials(project.type, RESERVED, 'external:construction') });
  if (!posted.ok) throw new Error(`project ${queueId} has lost its reserved ${posted.commodity}`);
  world.queue = world.queue.map((p): Project => (p.id === queueId ? { ...p, state: 'active' } : p));
  // Cancelling now refunds less, so a cancel drawn up before this must not go through.
  touchTile(world, project.tileId);
}

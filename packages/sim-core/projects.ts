import { edgeWorks, facilities } from '@civilarium/content';
import type { Facility } from '@civilarium/content';
import { allocateId, milliunits } from '@civilarium/contracts';
import type {
  Account, CancelProject, Command, CommandRefusal, Milliunits, MoveProject, PlaceBuilding, PlacePath, Project, ProjectId,
  SetPlaces, TileId, Transfer, World, WorldView,
} from '@civilarium/contracts';
import { HALL, RESERVED } from './accounts.ts';
import type { Plan } from './clock.ts';
import { edgeModeAt } from './edges.ts';
import { pairKey, tilePair } from './hex.ts';
import { post } from './ledger.ts';
import { routeBetween } from './routes.ts';
import { placementRules } from './sites.ts';
import { isDiscovered } from './known.ts';
import { planPolicy, planSale } from './market.ts';
import { planResearch } from './research.ts';
import { planWaterChoice } from './cooperation.ts';
import { planDevelopmentAnswer, planZone } from './development.ts';
import { allSeatsAt } from './staffing.ts';

const MATERIALS = ['wood', 'stone'] as const;

const refuse = (reason: CommandRefusal): Plan<CommandRefusal> => ({ ok: false, reason });

const worksOf = (type: Project['type']): Facility => (type === 'path' || type === 'bridge' ? edgeWorks[type] : facilities[type]);

/** Moves a project's materials, or the part of them that `share` returns. Costs of zero are left out. */
function materials(type: Project['type'], source: Account, destination: Account, share = (cost: Milliunits) => cost): Transfer[] {
  return MATERIALS.map((commodity) => ({ source, destination, commodity, quantity: share(worksOf(type)[commodity]) }))
    .filter((transfer) => transfer.quantity > 0);
}

/** Half a cost, rounded down to whole units: costs are whole, so half of 1 wood is nothing (GDD section 03). */
const half = (cost: Milliunits): Milliunits => milliunits(Math.floor(cost / 2000) * 1000);

/** The revision of the tile or edge a project is on. */
export const projectRevision = (world: WorldView, project: Project): number =>
  ('edge' in project ? world.edgeRevisions[pairKey(project.edge)] : world.tileRevisions[project.tileId - 1]) ?? 0;

/** Marks a change to what stands or is planned somewhere, which makes commands drawn up before it stale. */
export function touchTarget(world: World, project: Project): void {
  const next = projectRevision(world, project) + 1;
  if ('edge' in project) world.edgeRevisions[pairKey(project.edge)] = next;
  else world.tileRevisions[project.tileId - 1] = next;
}

/** Hands a new project the next ID and puts it last in the queue. */
function enqueue(world: World, make: (id: ProjectId) => Project): ProjectId {
  const { id, cursor } = allocateId<ProjectId>(world.nextId);
  world.nextId = cursor;
  const project = make(id);
  world.queue.push(project);
  touchTarget(world, project);
  return id;
}

/** Settlers walk only on built paths, so a site needs an unbroken one from the hall. */
function hasPathAccess(world: WorldView, tileId: TileId): boolean {
  const hall = world.buildings.find((b) => b.type === 'hall');
  return hall !== undefined && routeBetween(world, hall.tileId, tileId) !== null;
}

/** Checks technology, terrain and path access; the ledger checks the cost when it posts (TDD section 01). */
export function planPlacement(world: WorldView, { seq, recipe, tileId, tileRevision }: PlaceBuilding): Plan<CommandRefusal> {
  // The type rules these out, but a command can arrive from a message or a save.
  if (!Object.hasOwn(facilities, recipe)) return refuse('unknown-recipe');
  const { technology } = facilities[recipe];
  if (technology !== undefined && !isDiscovered(world, technology)) return refuse('needs-technology');
  const tile = world.map.tiles[tileId - 1];
  if (!tile) return refuse('unknown-tile');
  if (world.tileRevisions[tileId - 1] !== tileRevision) return refuse('stale-tile');
  // Phase 9 decision 2: a ruin occupies its cell until it is cleared.
  if ([...world.buildings, ...world.queue, ...(world.campaign?.ruins ?? [])].some((b) => 'tileId' in b && b.tileId === tileId)) return refuse('occupied');
  if (!placementRules(world.map.tiles, world.map.river)[recipe](tile)) return refuse('wrong-terrain');
  if (!hasPathAccess(world, tileId)) return refuse('no-path-access');
  return {
    ok: true,
    causeId: `command:${seq}`,
    transfers: materials(recipe, HALL, RESERVED),
    commit: (next) => enqueue(next, (id) => ({ id, type: recipe, tileId, state: 'queued', crewDays: facilities[recipe].crewDays })),
  };
}

/** The documents set no terrain or access rule for paths, so any two neighboring land cells can be joined. */
function planPath(world: WorldView, { seq, edge: [a, b], edgeRevision }: PlacePath): Plan<CommandRefusal> {
  if (!world.map.tiles[a - 1]?.neighbors.includes(b)) return refuse('unknown-edge');
  const edge = tilePair(a, b);
  const key = pairKey(edge);
  if ((world.edgeRevisions[key] ?? 0) !== edgeRevision) return refuse('stale-edge');
  if (world.edges.some((e) => pairKey(e.endpoints) === key)
    || world.queue.some((p) => 'edge' in p && pairKey(p.edge) === key)) return refuse('path-exists');
  const mode = edgeModeAt(world, edge);
  return {
    ok: true,
    causeId: `command:${seq}`,
    transfers: materials(mode, HALL, RESERVED),
    commit: (next) => enqueue(next, (id) => ({ id, type: mode, edge, state: 'queued', crewDays: edgeWorks[mode].crewDays })),
  };
}

const staleReason = (project: Project): CommandRefusal => ('edge' in project ? 'stale-edge' : 'stale-tile');

/** A full refund while queued, half once work has begun (GDD section 03). */
function planCancel(world: WorldView, { seq, queueId, targetRevision }: CancelProject): Plan<CommandRefusal> {
  const project = world.queue.find((p) => p.id === queueId);
  if (!project) return refuse('unknown-project');
  if (projectRevision(world, project) !== targetRevision) return refuse(staleReason(project));
  return {
    ok: true,
    causeId: `command:${seq}`,
    // Active work has already sent its materials out of the stores, so salvage comes back from there.
    transfers: project.state === 'queued'
      ? materials(project.type, RESERVED, HALL)
      : materials(project.type, 'external:construction', HALL, half),
    commit: (next) => {
      next.queue = next.queue.filter((p) => p.id !== queueId);
      touchTarget(next, project);
      return undefined;
    },
  };
}

/** The queue can be reordered until work starts (GDD section 03), so nothing moves the active project or passes it. */
function planMove(world: WorldView, { seq, queueId, before, targetRevision }: MoveProject): Plan<CommandRefusal> {
  const project = world.queue.find((p) => p.id === queueId);
  const target = world.queue.find((p) => p.id === before);
  if (!project || (before !== null && !target)) return refuse('unknown-project');
  if (projectRevision(world, project) !== targetRevision) return refuse(staleReason(project));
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

/**
 * Decision 9: sets the places a building offers. Workers beyond the new number leave, the latest hired first and then
 * the highest ID, and choose again at the next dawn like anyone without work.
 */
function planPlaces(world: WorldView, { seq, buildingId, places, tileRevision }: SetPlaces): Plan<CommandRefusal> {
  const building = world.buildings.find((b) => b.id === buildingId);
  if (!building) return refuse('unknown-building');
  if ((world.tileRevisions[building.tileId - 1] ?? 0) !== tileRevision) return refuse('stale-tile');
  if (!Number.isSafeInteger(places) || places < 0 || places > allSeatsAt(building)) return refuse('too-many-places');
  return {
    ok: true,
    causeId: `command:${seq}`,
    transfers: [],
    commit: (next) => {
      const hired = (id: number): number => next.citizens.find((c) => c.id === id)?.hiredDay ?? 0;
      const leaving = new Set([...building.assignedIds].sort((a, b) => hired(b) - hired(a) || b - a)
        .slice(0, Math.max(0, building.assignedIds.length - places)));
      next.buildings = next.buildings.map((b) => (b.id === buildingId
        ? { ...b, places, assignedIds: b.assignedIds.filter((id) => !leaving.has(id)) }
        : b));
      next.citizens = next.citizens.map((c) => (leaving.has(c.id) ? { ...c, workplaceId: null, hiredDay: null } : c));
      return undefined;
    },
  };
}

export function planCommand(world: WorldView, command: Command): Plan<CommandRefusal> {
  switch (command.type) {
    case 'PlaceBuilding': return planPlacement(world, command);
    case 'PlacePath': return planPath(world, command);
    case 'CancelProject': return planCancel(world, command);
    case 'MoveProject': return planMove(world, command);
    case 'SetPlaces': return planPlaces(world, command);
    case 'SetResearch': return planResearch(world, command);
    case 'SetPolicy': return planPolicy(world, command);
    case 'SellGoods': return planSale(world, command);
    // The village harness has no island events (Phase 4 decision 7).
    case 'AnswerEvent': return { ok: false, reason: 'unknown-proposal' };
    // Nor demolition, which moves households (Phase 4 decision 9).
    case 'Demolish': return { ok: false, reason: 'unknown-building' };
    case 'SetWaterChoice': return planWaterChoice(world, command);
    case 'ZoneCell': return planZone(world, command);
    case 'AnswerDevelopment': return planDevelopmentAnswer(world, command);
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
  touchTarget(world, project);
}

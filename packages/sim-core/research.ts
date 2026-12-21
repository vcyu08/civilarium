import { EFFECTS, ERA_OPENS_AFTER, ERAS, KNOWLEDGE, RESEARCH } from '@civilarium/content';
import { milliunits, RESEARCH_IDS } from '@civilarium/contracts';
import type { CommandRefusal, Era, ResearchId, SetResearch, StoreAccount, World, WorldView } from '@civilarium/contracts';

export { isDiscovered } from './known.ts';
import type { Plan } from './clock.ts';
import { paveAll } from './discoveries.ts';
import { isDiscovered } from './known.ts';
import { balance, openStore, post } from './ledger.ts';
import { shiftsAt } from './staffing.ts';

// GDD section 04 and Phase 3 Task 3. Knowledge made anywhere goes to one public pool; the chosen project draws from it
// each day close into its own account, so its points stay with it when the player changes project (decision 11).
// Completion spends the project's cost once, to outside the island, and records the discovery.

export const KNOWLEDGE_POOL: StoreAccount = 'store:knowledge';
export const projectAccount = (project: ResearchId): StoreAccount => `store:research:${project}`;

const isProject = (value: unknown): value is ResearchId => RESEARCH_IDS.includes(value as ResearchId);


/** An era is open from the start (Dawn), or after three discoveries in the era before it. */
export function eraOpen(world: WorldView, era: Era): boolean {
  const before = ERAS[ERAS.indexOf(era) - 1];
  if (before === undefined) return true;
  return world.discoveries.filter((d) => RESEARCH[d.project].era === before).length >= ERA_OPENS_AFTER;
}

/** Points a project holds, in thousandths. */
export const pointsOf = (world: WorldView, project: ResearchId): number =>
  (world.accounts[projectAccount(project)] ? balance(world, projectAccount(project), 'knowledge') : 0);

/** Why a project cannot be chosen now, or null when it can. */
export function researchRefusal(world: WorldView, project: ResearchId): CommandRefusal | null {
  if (isDiscovered(world, project)) return 'already-discovered';
  if (!eraOpen(world, RESEARCH[project].era)) return 'era-locked';
  if (RESEARCH[project].requires.some((r) => !isDiscovered(world, r))) return 'needs-prerequisite';
  return null;
}

export function planResearch(world: WorldView, { seq, project }: SetResearch): Plan<CommandRefusal> {
  if (project !== null && !isProject(project)) return { ok: false, reason: 'unknown-research' };
  const refusal = project === null ? null : researchRefusal(world, project);
  if (refusal) return { ok: false, reason: refusal };
  return { ok: true, causeId: `command:${seq}`, transfers: [], commit: (next) => { next.research = project; return undefined; } };
}

const ensure = (world: World, account: StoreAccount): void => { if (!world.accounts[account]) openStore(world, account); };

/** Adds knowledge to the pool from outside the island's stores, for one named cause. */
export function addKnowledge(world: World, causeId: string, source: `external:${string}`, quantity: number): void {
  if (quantity <= 0) return;
  ensure(world, KNOWLEDGE_POOL);
  post(world, { causeId, transfers: [{ source, destination: KNOWLEDGE_POOL, commodity: 'knowledge', quantity: milliunits(quantity) }] });
}

interface Source {
  readonly causeId: string;
  readonly source: `external:${string}`;
  readonly quantity: number;
}

/** Where today's knowledge comes from: the hall's 0.25, and each school's 2 at full staffing (3 with Academy). */
function sources(world: WorldView): Source[] {
  const academy = isDiscovered(world, 'academy') ? EFFECTS.academySchool : 1000;
  return [
    { causeId: 'knowledge:hall', source: 'external:hall-study', quantity: KNOWLEDGE.hallPerDay },
    ...world.buildings.filter((b) => b.type === 'school').map((school): Source => ({
      causeId: `building:${school.id}`, source: 'external:teaching',
      quantity: Math.floor((KNOWLEDGE.schoolPerDay * shiftsAt(world, school).length * academy) / 2000),
    })),
  ];
}

/** Day close: each source adds its knowledge to the pool. */
export function makeKnowledge(world: World): void {
  for (const { causeId, source, quantity } of sources(world)) addKnowledge(world, causeId, source, quantity);
}

/** Knowledge a day at today's staffing, in thousandths. */
export const knowledgePerDay = (world: WorldView): number => sources(world).reduce((sum, s) => sum + s.quantity, 0);

/** Knowledge waiting in the pool for a project. */
export const poolOf = (world: WorldView): number => (world.accounts[KNOWLEDGE_POOL] ? balance(world, KNOWLEDGE_POOL, 'knowledge') : 0);

export interface ProjectView {
  readonly project: ResearchId;
  readonly era: Era;
  readonly cost: number;
  readonly points: number;
  readonly chosen: boolean;
  readonly status: 'discovered' | 'open' | 'era-locked' | 'needs-prerequisite';
  /** Projects still to discover first, prerequisites of prerequisites included, in the table's order. */
  readonly first: readonly ResearchId[];
  /** Knowledge still needed for those and this one, less what waits in the pool. */
  readonly remaining: number;
  /** Days at today's rate, or null with no knowledge coming in. */
  readonly days: number | null;
}

/** The research panel (Phase 3 Task 10): every project, in the GDD's order, and what reaching it would take. */
export function researchView(world: WorldView): ProjectView[] {
  const rate = knowledgePerDay(world);
  const pool = poolOf(world);
  const before = (project: ResearchId): ResearchId[] => RESEARCH[project].requires
    .flatMap((r) => (isDiscovered(world, r) ? [] : [...before(r), r]));
  return RESEARCH_IDS.map((project): ProjectView => {
    const first = RESEARCH_IDS.filter((p) => before(project).includes(p));
    const done = isDiscovered(world, project);
    const owed = done ? 0 : [...first, project].reduce((sum, p) => sum + RESEARCH[p].cost - pointsOf(world, p), 0);
    const remaining = Math.max(0, owed - pool);
    const refusal = researchRefusal(world, project);
    return {
      project, era: RESEARCH[project].era, cost: RESEARCH[project].cost, points: pointsOf(world, project), chosen: world.research === project,
      status: done ? 'discovered' : refusal === 'era-locked' ? 'era-locked' : refusal === 'needs-prerequisite' ? 'needs-prerequisite' : 'open',
      first, remaining, days: done ? 0 : rate > 0 ? Math.ceil(remaining / rate) : null,
    };
  });
}

/** Day close, after knowledge is made: the chosen project draws what it still needs, and completes when it has it all. */
export function advanceResearch(world: World): void {
  const project = world.research;
  if (project === null || !world.accounts[KNOWLEDGE_POOL]) return;
  const { cost } = RESEARCH[project];
  ensure(world, projectAccount(project));
  const draw = Math.min(balance(world, KNOWLEDGE_POOL, 'knowledge'), cost - pointsOf(world, project));
  if (draw > 0) {
    post(world, { causeId: `research:${project}`, transfers: [{ source: KNOWLEDGE_POOL, destination: projectAccount(project), commodity: 'knowledge', quantity: milliunits(draw) }] });
  }
  if (pointsOf(world, project) < cost) return;
  post(world, { causeId: `discovery:${project}`, transfers: [{ source: projectAccount(project), destination: 'external:research', commodity: 'knowledge', quantity: cost }] });
  world.discoveries.push({ project, tick: world.tick });
  world.research = null;
  if (project === 'roads') paveAll(world);
}

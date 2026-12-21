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

/** Day close: the hall's 0.25, and each school's 2 at full staffing (3 with Academy), shared by its teachers at work. */
export function makeKnowledge(world: World): void {
  addKnowledge(world, 'knowledge:hall', 'external:hall-study', KNOWLEDGE.hallPerDay);
  const academy = isDiscovered(world, 'academy') ? EFFECTS.academySchool : 1000;
  for (const school of world.buildings.filter((b) => b.type === 'school')) {
    const teachers = shiftsAt(world, school).length;
    addKnowledge(world, `building:${school.id}`, 'external:teaching', Math.floor((KNOWLEDGE.schoolPerDay * teachers * academy) / 2000));
  }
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

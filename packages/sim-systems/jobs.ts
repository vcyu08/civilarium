import { BENEFITS, dayOfTick, permille, TRADES } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, CitizenId, Trade, World, WorldView } from '@civilarium/contracts';
import {
  ageInYears, CHOICE, isAdult, isSick, JOB_BENEFITS, JOB_TRADE, livingCitizens, randomFraction, RAMP, routeFromHome, SCHOOL, seatsAt,
  seedKey, streams,
} from '@civilarium/sim-core';
import type { JobType } from '@civilarium/sim-core';
import { enroll } from './school.ts';

// M09 job choice, with studying as one more option (M14, Phase 2 decision 6). Utility is in whole millionths:
// weights and benefits are both thousandths, so their products add up exactly, and the keyed noise is a whole number
// too. A choice never depends on the order citizens are read in.

const isJob = (type: string): type is JobType => Object.hasOwn(JOB_TRADE, type);
/** The noise for studying at a school is drawn apart from the noise for teaching there. */
const STUDY_DRAW = 0x8000_0000;

/** Keyed noise within ±0.01 for one citizen and one option (a building, or 0 for no job), in millionths. */
export function noiseOf(world: WorldView, citizenId: CitizenId, option: number): number {
  const fraction = randomFraction(seedKey(world.seed), streams.decisions, world.tick, citizenId, option);
  return Math.floor(fraction * (2 * CHOICE.noise + 1)) - CHOICE.noise;
}

const benefitsOf = (citizen: Citizen, kind: JobType | 'study' | 'none'): number =>
  BENEFITS.reduce((sum, b) => sum + citizen.weights[b] * JOB_BENEFITS[kind][b], 0);
const leaving = (citizen: Citizen, buildingId: BuildingId | null): number =>
  (citizen.workplaceId !== null && citizen.workplaceId !== buildingId ? CHOICE.switchingCost : 0);

/**
 * Uᵢ(a) = Σ wᵢⱼ bⱼ(a) − travel − switching cost + ε for a job at `building`, or null when no route leads there.
 * Leaving a current job costs 0.08; taking one with no job does not.
 */
export function utility(world: WorldView, citizen: Citizen, building: Building): number | null {
  if (!isJob(building.type)) return null;
  const route = routeFromHome(world, citizen, building);
  if (!route) return null;
  return benefitsOf(citizen, building.type) - CHOICE.travelPerEdge * (route.tiles.length - 1) - leaving(citizen, building.id)
    + noiseOf(world, citizen.id, building.id);
}

/** The trade a student would take: that of the job they score highest, among trades below the cap. Ties keep trade order. */
export function courseTrade(citizen: Citizen): Trade | null {
  let best: { trade: Trade; score: number } | null = null;
  for (const trade of TRADES) {
    if (citizen.skill[trade] >= SCHOOL.maxSkill) continue;
    const job = (Object.keys(JOB_TRADE) as JobType[]).find((type) => JOB_TRADE[type] === trade);
    const score = job === undefined ? 0 : benefitsOf(citizen, job);
    if (best === null || score > best.score) best = { trade, score };
  }
  return best?.trade ?? null;
}

interface Option {
  /** `job:<id>`, `study:<id>` or `none`. */
  readonly key: string;
  readonly buildingId: BuildingId | null;
  readonly score: number;
}

/** Best first; ties go to the lower building ID, a job before a course there, and no job last. */
const byPreference = (a: Option, b: Option): number =>
  b.score - a.score || (a.buildingId ?? Infinity) - (b.buildingId ?? Infinity) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

/** A citizen's options: their own place, open places they can reach (jobs for adults only), courses, and nothing. */
function optionsOf(world: WorldView, citizen: Citizen, open: ReadonlyMap<string, number>): Option[] {
  const adult = isAdult(citizen, dayOfTick(world.tick));
  const trade = ageInYears(citizen, dayOfTick(world.tick)) >= SCHOOL.studentAge ? courseTrade(citizen) : null;
  const options = world.buildings.flatMap((b): Option[] => {
    const found: Option[] = [];
    if (adult && (b.id === citizen.workplaceId || (open.get(`job:${b.id}`) ?? 0) > 0)) {
      const score = utility(world, citizen, b);
      if (score !== null) found.push({ key: `job:${b.id}`, buildingId: b.id, score });
    }
    const route = b.type === 'school' && trade !== null && (open.get(`study:${b.id}`) ?? 0) > 0 ? routeFromHome(world, citizen, b) : null;
    if (route) {
      const score = benefitsOf(citizen, 'study') - CHOICE.travelPerEdge * (route.tiles.length - 1) - leaving(citizen, null)
        + noiseOf(world, citizen.id, STUDY_DRAW + b.id);
      found.push({ key: `study:${b.id}`, buildingId: b.id, score });
    }
    return found;
  });
  const idle = benefitsOf(citizen, 'none') - leaving(citizen, null) + noiseOf(world, citizen.id, 0);
  return [...options, { key: 'none', buildingId: null, score: idle }].sort(byPreference);
}

/** Open places at the start of a choice: jobs left after their holders, student places left after students. */
function openPlaces(world: WorldView): Map<string, number> {
  const open = new Map<string, number>();
  for (const b of world.buildings) {
    open.set(`job:${b.id}`, seatsAt(b) - b.assignedIds.length);
    if (b.type === 'school') open.set(`study:${b.id}`, SCHOOL.students - world.citizens.filter((c) => c.study?.schoolId === b.id).length);
  }
  return open;
}

/**
 * The choosers pick at once. Each proposes to their best option; a building keeps the highest scores, then the
 * lowest IDs, up to its open places, and turns the rest away to try their next choice (deferred acceptance). Their
 * own place and having no job always accept. Places that choosers leave open only the next time anyone chooses.
 */
export function chooseJobs(world: World, choosers: readonly CitizenId[]): void {
  const open = openPlaces(world);
  const people = world.citizens.filter((c) => choosers.includes(c.id)).sort((a, b) => a.id - b.id);
  const options = new Map(people.map((c) => [c.id, optionsOf(world, c, open)]));
  const next = new Map(people.map((c) => [c.id, 0]));
  const final = new Map<CitizenId, string>();
  const held = new Map<string, { id: CitizenId; score: number }[]>();
  let free = people.map((c) => c.id);
  while (free.length > 0) {
    const turnedAway: CitizenId[] = [];
    for (const id of free) {
      const choice = options.get(id)?.[next.get(id) ?? 0];
      next.set(id, (next.get(id) ?? 0) + 1);
      if (!choice) continue;
      const own = world.citizens.find((c) => c.id === id)?.workplaceId ?? null;
      if (choice.key === 'none' || choice.key === `job:${own}`) {
        final.set(id, choice.key);
        continue;
      }
      const holders = [...(held.get(choice.key) ?? []), { id, score: choice.score }].sort((a, b) => b.score - a.score || a.id - b.id);
      const places = open.get(choice.key) ?? 0;
      held.set(choice.key, holders.slice(0, places));
      turnedAway.push(...holders.slice(places).map((h) => h.id));
    }
    free = turnedAway.sort((a, b) => a - b);
  }
  for (const [key, holders] of held) for (const h of holders) final.set(h.id, key);
  apply(world, final);
}

/** Applies the choices that change anything: a new job at the newcomer or graduate ramp, a course, or no job. */
function apply(world: World, final: ReadonlyMap<CitizenId, string>): void {
  const today = dayOfTick(world.tick);
  for (const [id, key] of [...final].sort(([a], [b]) => a - b)) {
    const citizen = world.citizens.find((c) => c.id === id);
    if (!citizen || key === `job:${citizen.workplaceId}` || (key === 'none' && citizen.workplaceId === null)) continue;
    const [kind, raw] = key.split(':');
    const buildingId = Number(raw) as BuildingId;
    if (kind === 'study') {
      const trade = courseTrade(citizen);
      if (trade !== null) enroll(world, id, buildingId, trade);
      continue;
    }
    world.buildings = world.buildings.map((b) => {
      const kept = b.assignedIds.filter((m) => m !== id);
      return kind === 'job' && b.id === buildingId ? { ...b, assignedIds: [...kept, id].sort((x, y) => x - y) } : kept.length === b.assignedIds.length ? b : { ...b, assignedIds: kept };
    });
    const type = world.buildings.find((b) => b.id === buildingId)?.type;
    const trained = type !== undefined && isJob(type) && citizen.graduated.includes(JOB_TRADE[type]);
    world.citizens = world.citizens.map((c) => {
      if (c.id !== id) return c;
      return kind === 'job'
        ? { ...c, workplaceId: buildingId, hiredDay: today, ramp: permille(trained ? RAMP.graduate : RAMP.newcomer), lastChoiceTick: world.tick }
        : { ...c, workplaceId: null, hiredDay: null, lastChoiceTick: world.tick };
    });
  }
}

/**
 * Who chooses: the living and well, not already studying. Adults choose jobs and courses; children from 10 may
 * choose a course (decision 6). A course is kept to the end.
 */
function choosers(world: WorldView, idleOnly: boolean): CitizenId[] {
  const today = dayOfTick(world.tick);
  return livingCitizens(world)
    .filter((c) => !isSick(c, world.tick) && c.study === null && ageInYears(c, today) >= (idleOnly ? 0 : SCHOOL.studentAge))
    .filter((c) => (idleOnly ? isAdult(c, today) && c.workplaceId === null : isAdult(c, today) || ageInYears(c, today) >= SCHOOL.studentAge))
    .map((c) => c.id);
}

/** Dawn: adults with no job look at the open places. */
export const seekJobs = (world: World): void => chooseJobs(world, choosers(world, true));

/** Month close: every adult, and every child from 10, reconsiders (M09). */
export const reconsiderJobs = (world: World): void => chooseJobs(world, choosers(world, false));

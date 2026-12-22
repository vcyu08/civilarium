import { BENEFITS, dayOfTick, gameDay, permille, TICKS_PER_DAY, TRADES } from '@civilarium/contracts';
import type { Benefit, Building, BuildingId, Citizen, CitizenId, TermValue, Trade, UtilityTerm, World, WorldView } from '@civilarium/contracts';
import {
  ageInYears, CHOICE, dailyOutput, isAdult, isSick, JOB_BENEFITS, JOB_TRADE, laborAt, livingCitizens, randomFraction, RAMP, recipeOf,
  bonusAt, expectedWage, incomeBenefit, laborOf, pinShifts, recipeIn, routeFromHome, SCHOOL, seatsAt, seedKey, shiftsAt, streams, laborEffect,
} from '@civilarium/sim-core';
import type { JobType } from '@civilarium/sim-core';
import { record } from './events.ts';
import { enroll, studentPlaces } from './school.ts';

/** The workplaces whose output M02 can tie to one worker's labor (Phase 4 decision 11). */
const LABOR_EFFECT_TYPES = new Set(['farm', 'dock', 'well']);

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

/** What a citizen could do: a job or a course at a building, or nothing. */
type Choice = { readonly kind: 'job' | 'study'; readonly building: Building } | { readonly kind: 'none' };
const TERMS: readonly UtilityTerm[] = [...BENEFITS, 'travel', 'switching', 'noise'];

/** The parts of Uᵢ(a) = Σ wᵢⱼ bⱼ(a) − travel − switching cost + ε, or null when no route leads there. */
function termsOf(world: WorldView, citizen: Citizen, choice: Choice): Record<UtilityTerm, number> | null {
  const benefits = choice.kind === 'none' ? 'none' : choice.kind === 'study' ? 'study' : choice.building.type;
  if (benefits !== 'none' && benefits !== 'study' && !isJob(benefits)) return null;
  const route = choice.kind === 'none' ? null : routeFromHome(world, citizen, choice.building);
  if (choice.kind !== 'none' && !route) return null;
  const option = choice.kind === 'none' ? 0 : choice.kind === 'study' ? STUDY_DRAW + choice.building.id : choice.building.id;
  const kept = choice.kind === 'job' ? choice.building.id : null;
  const income = choice.kind === 'job' ? jobIncome(world, citizen, choice.building) : JOB_BENEFITS[benefits].income;
  return {
    ...(Object.fromEntries(BENEFITS.map((b) => [b, citizen.weights[b] * (b === 'income' ? income : JOB_BENEFITS[benefits][b])])) as Record<Benefit, number>),
    travel: route ? -CHOICE.travelPerEdge * (route.tiles.length - 1) : 0,
    switching: -leaving(citizen, kept),
    noise: noiseOf(world, citizen.id, option),
  };
}

const total = (terms: Record<UtilityTerm, number>): number => TERMS.reduce((sum, t) => sum + terms[t], 0);

/** The ramp a citizen would work at: their own where they work now, else a newcomer's, or a graduate's in their trade. */
function rampAt(citizen: Citizen, building: Building): number {
  if (citizen.workplaceId === building.id) return citizen.ramp;
  const trade = isJob(building.type) ? JOB_TRADE[building.type] : null;
  return trade !== null && citizen.graduated.includes(trade) ? RAMP.graduate : RAMP.newcomer;
}

/** The labor of a citizen's current job, which the last payroll already counted. */
function currentLabor(world: WorldView, citizen: Citizen): number {
  const job = world.buildings.find((b) => b.id === citizen.workplaceId);
  return job ? laborOf(world, citizen, job, citizen.ramp) : 0;
}

/** Decision 6: a job's income benefit is its expected wage for this citizen after the hire. */
export function jobIncome(world: WorldView, citizen: Citizen, building: Building): number {
  const kind = isJob(building.type) ? building.type : 'none';
  const labor = laborOf(world, citizen, building, rampAt(citizen, building));
  return incomeBenefit(world, expectedWage(world, labor, currentLabor(world, citizen)), JOB_BENEFITS[kind].income);
}

/**
 * Uᵢ(a) for a job at `building`, or null when no route leads there. Leaving a current job costs 0.08; taking one
 * with no job does not.
 */
export function utility(world: WorldView, citizen: Citizen, building: Building): number | null {
  const terms = termsOf(world, citizen, { kind: 'job', building });
  return terms === null ? null : total(terms);
}

/**
 * For the job board: how much more a citizen gets from staying put than from a job at `building`, and the term that
 * holds them most. The passing whim is left out, so the answer does not flicker from day to day. Null with no route.
 */
export function compareWithStaying(world: WorldView, citizen: Citizen, building: Building): { gap: number; held: UtilityTerm } | null {
  const own = world.buildings.find((b) => b.id === citizen.workplaceId);
  const here = termsOf(world, citizen, { kind: 'job', building });
  const stay = termsOf(world, citizen, own ? { kind: 'job', building: own } : { kind: 'none' });
  if (!here || !stay) return null;
  const calm = (terms: Record<UtilityTerm, number>) => ({ ...terms, noise: 0 });
  const gap = total(calm(stay)) - total(calm(here));
  const [first] = TERMS.map((term) => ({ term, value: calm(stay)[term] - calm(here)[term] }))
    .sort((x, y) => y.value - x.value || TERMS.indexOf(x.term) - TERMS.indexOf(y.term));
  return { gap, held: first?.term ?? 'switching' };
}

/** The two terms that favored a choice most over staying put, largest first (TDD section 02). */
function reasons(world: WorldView, citizen: Citizen, choice: Choice): TermValue[] {
  const own = world.buildings.find((b) => b.id === citizen.workplaceId);
  const chosen = termsOf(world, citizen, choice);
  const stay = termsOf(world, citizen, own ? { kind: 'job', building: own } : { kind: 'none' });
  if (!chosen || !stay) return [];
  return TERMS.map((term) => ({ term, value: chosen[term] - stay[term] }))
    .filter((t) => t.value > 0)
    .sort((a, b) => b.value - a.value || TERMS.indexOf(a.term) - TERMS.indexOf(b.term))
    .slice(0, 2);
}

/**
 * M14: what a worker's leaving costs their building on its next working day, Y(L) − Y(L without them), in
 * milliunits of its output, with the same remainder carried. Zero where nothing is produced.
 */
function leavingCost(world: WorldView, citizen: Citizen): number {
  const building = world.buildings.find((b) => b.id === citizen.workplaceId);
  const recipe = building ? recipeOf(building.type) : undefined;
  if (!building || !recipe) return 0;
  const day = gameDay(dayOfTick(world.tick) + (world.tick % TICKS_PER_DAY === TICKS_PER_DAY - 1 ? 1 : 0));
  const output = (view: WorldView): number => pinShifts(view, () => {
    const b = view.buildings.find((x) => x.id === building.id) ?? building;
    return dailyOutput(recipeIn(view, recipe), shiftsAt(view, b).length, day, b.remainder, laborAt(view, b), bonusAt(view, b.type, recipe, b.tileId)).quantity;
  });
  const without: WorldView = {
    ...world,
    buildings: world.buildings.map((b) => (b.id === building.id ? { ...b, assignedIds: b.assignedIds.filter((m) => m !== citizen.id) } : b)),
  };
  return output(world) - output(without);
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
      const terms = termsOf(world, citizen, { kind: 'job', building: b });
      if (terms !== null) found.push({ key: `job:${b.id}`, buildingId: b.id, score: total(terms) });
    }
    if (b.type === 'school' && trade !== null && (open.get(`study:${b.id}`) ?? 0) > 0) {
      const terms = termsOf(world, citizen, { kind: 'study', building: b });
      if (terms !== null) found.push({ key: `study:${b.id}`, buildingId: b.id, score: total(terms) });
    }
    return found;
  });
  const idle = termsOf(world, citizen, { kind: 'none' });
  return [...options, { key: 'none', buildingId: null, score: idle === null ? 0 : total(idle) }].sort(byPreference);
}

/** Open places at the start of a choice: jobs left after their holders, student places left after students. */
function openPlaces(world: WorldView): Map<string, number> {
  const open = new Map<string, number>();
  for (const b of world.buildings) {
    open.set(`job:${b.id}`, seatsAt(b) - b.assignedIds.length);
    if (b.type === 'school') open.set(`study:${b.id}`, studentPlaces(world, b.id) - world.citizens.filter((c) => c.study?.schoolId === b.id).length);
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
  // Scoring reads and never writes, so today's shifts are worked out once for all of it (TDD section 10).
  const options = pinShifts(world, () => new Map(people.map((c) => [c.id, optionsOf(world, c, open)])));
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
    const building = world.buildings.find((b) => b.id === buildingId);
    const choice: Choice = kind === 'none' || !building ? { kind: 'none' } : { kind: kind === 'study' ? 'study' : 'job', building };
    const left = world.buildings.find((b) => b.id === citizen.workplaceId);
    // The record's figures only read the world as it stands before this move, so its shifts are worked out once.
    const { cost, lost, terms } = pinShifts(world, () => ({
      cost: leavingCost(world, citizen),
      lost: left && LABOR_EFFECT_TYPES.has(left.type) ? laborEffect(world, left, id) : null,
      terms: reasons(world, citizen, choice),
    }));
    record(world, 'job-change', [id], {
      location: choice.kind === 'none' ? null : buildingId,
      measurements: {
        from: citizen.workplaceId ?? 0, to: choice.kind === 'none' ? 0 : buildingId, study: kind === 'study' ? 1 : 0,
        cost,
        // Phase 4 decision 11: the output the old workplace loses with this worker's labor, where M02 can isolate it.
        ...(lost !== null ? { outputLost: lost } : {}),
      },
      terms,
    });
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
    const trade = type !== undefined && isJob(type) ? JOB_TRADE[type] : null;
    const trained = trade !== null && citizen.graduated.includes(trade);
    world.citizens = world.citizens.map((c) => {
      if (c.id !== id) return c;
      return kind === 'job'
        ? { ...c, workplaceId: buildingId, hiredDay: today, ramp: permille(trained ? RAMP.graduate : RAMP.newcomer), lastChoiceTick: world.tick }
        : { ...c, workplaceId: null, hiredDay: null, lastChoiceTick: world.tick };
    });
  }
}

/**
 * M08's acceptance (Phase 3 decision 7): a citizen offered one job or course takes it when M09 scores it above
 * staying where they are, switching cost and noise included. Returns whether they took it.
 */
export function offer(world: World, citizen: Citizen, kind: 'job' | 'study', building: Building): boolean {
  const own = world.buildings.find((b) => b.id === citizen.workplaceId);
  const here = termsOf(world, citizen, { kind, building });
  const stay = termsOf(world, citizen, own ? { kind: 'job', building: own } : { kind: 'none' });
  if (!here || !stay || total(here) <= total(stay)) return false;
  apply(world, new Map([[citizen.id, `${kind}:${building.id}`]]));
  return true;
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

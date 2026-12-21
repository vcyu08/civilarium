import { BENEFITS, dayOfTick, permille } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, CitizenId, World, WorldView } from '@civilarium/contracts';
import {
  adults, CHOICE, isSick, JOB_BENEFITS, randomFraction, RAMP, routeFromHome, seatsAt, seedKey, streams,
} from '@civilarium/sim-core';
import type { JobType } from '@civilarium/sim-core';

// M09 job choice. Utility is in whole millionths: weights and benefits are both thousandths, so their products add
// up exactly, and the keyed noise is a whole number too. A choice never depends on the order citizens are read in.

const JOBS: readonly string[] = ['farm', 'dock', 'well', 'lumberCamp', 'quarry', 'hall', 'school'];
const isJob = (type: string): type is JobType => JOBS.includes(type);

/** Keyed noise within ±0.01 for one citizen and one option (a building, or 0 for no job), in millionths. */
export function noiseOf(world: WorldView, citizenId: CitizenId, option: number): number {
  const fraction = randomFraction(seedKey(world.seed), streams.decisions, world.tick, citizenId, option);
  return Math.floor(fraction * (2 * CHOICE.noise + 1)) - CHOICE.noise;
}

const benefitsOf = (citizen: Citizen, kind: JobType | 'study' | 'none'): number =>
  BENEFITS.reduce((sum, b) => sum + citizen.weights[b] * JOB_BENEFITS[kind][b], 0);

/**
 * Uᵢ(a) = Σ wᵢⱼ bⱼ(a) − travel − switching cost + ε for a job at `building`, or null when no route leads there.
 * Leaving a current job costs 0.08; taking one with no job does not.
 */
export function utility(world: WorldView, citizen: Citizen, building: Building): number | null {
  if (!isJob(building.type)) return null;
  const route = routeFromHome(world, citizen, building);
  if (!route) return null;
  const switching = citizen.workplaceId !== null && citizen.workplaceId !== building.id ? CHOICE.switchingCost : 0;
  return benefitsOf(citizen, building.type) - CHOICE.travelPerEdge * (route.tiles.length - 1) - switching
    + noiseOf(world, citizen.id, building.id);
}

/** Having no job: no benefits, the switching cost for leaving one, and its own noise. */
const idleUtility = (world: WorldView, citizen: Citizen): number =>
  benefitsOf(citizen, 'none') - (citizen.workplaceId === null ? 0 : CHOICE.switchingCost) + noiseOf(world, citizen.id, 0);

interface Option {
  readonly buildingId: BuildingId | null;
  readonly score: number;
}

/** Best first; ties go to the lower building ID, with no job last. */
const byPreference = (a: Option, b: Option): number => b.score - a.score || (a.buildingId ?? Infinity) - (b.buildingId ?? Infinity);

/** A citizen's options: their own place, buildings with an open place they can reach, and no job. */
function optionsOf(world: WorldView, citizen: Citizen, open: ReadonlyMap<BuildingId, number>): Option[] {
  const jobs = world.buildings.flatMap((b): Option[] => {
    if (b.id !== citizen.workplaceId && (open.get(b.id) ?? 0) <= 0) return [];
    const score = utility(world, citizen, b);
    return score === null ? [] : [{ buildingId: b.id, score }];
  });
  return [...jobs, { buildingId: null, score: idleUtility(world, citizen) }].sort(byPreference);
}

/**
 * The choosers pick jobs at once. Each proposes to their best option; a building keeps the highest scores, then the
 * lowest IDs, up to its open places, and turns the rest away to try their next choice (deferred acceptance). Their
 * own place and having no job always accept. Places that choosers leave open only the next time anyone chooses.
 */
export function chooseJobs(world: World, choosers: readonly CitizenId[]): void {
  const open = new Map(world.buildings.map((b) => [b.id, seatsAt(b) - b.assignedIds.length]));
  const people = world.citizens.filter((c) => choosers.includes(c.id)).sort((a, b) => a.id - b.id);
  const options = new Map(people.map((c) => [c.id, optionsOf(world, c, open)]));
  const next = new Map(people.map((c) => [c.id, 0]));
  const final = new Map<CitizenId, BuildingId | null>();
  const held = new Map<BuildingId, { id: CitizenId; score: number }[]>();
  let free = people.map((c) => c.id);
  while (free.length > 0) {
    const turnedAway: CitizenId[] = [];
    for (const id of free) {
      const choice = options.get(id)?.[next.get(id) ?? 0];
      next.set(id, (next.get(id) ?? 0) + 1);
      const own = world.citizens.find((c) => c.id === id)?.workplaceId ?? null;
      if (!choice) continue;
      if (choice.buildingId === null || choice.buildingId === own) {
        final.set(id, choice.buildingId);
        continue;
      }
      const holders = [...(held.get(choice.buildingId) ?? []), { id, score: choice.score }].sort((a, b) => b.score - a.score || a.id - b.id);
      const places = open.get(choice.buildingId) ?? 0;
      held.set(choice.buildingId, holders.slice(0, places));
      turnedAway.push(...holders.slice(places).map((h) => h.id));
    }
    free = turnedAway.sort((a, b) => a - b);
  }
  for (const [buildingId, holders] of held) for (const h of holders) final.set(h.id, buildingId);
  move(world, final);
}

/** Applies the choices that change a job: out of the old place, into the new one at the newcomer ramp, today. */
function move(world: World, final: ReadonlyMap<CitizenId, BuildingId | null>): void {
  const changes = new Map([...final].filter(([id, to]) => world.citizens.find((c) => c.id === id)?.workplaceId !== to));
  if (changes.size === 0) return;
  const today = dayOfTick(world.tick);
  world.buildings = world.buildings.map((b) => {
    const kept = b.assignedIds.filter((id) => !changes.has(id));
    const joined = [...changes].filter(([, to]) => to === b.id).map(([id]) => id);
    return kept.length === b.assignedIds.length && joined.length === 0 ? b : { ...b, assignedIds: [...kept, ...joined].sort((x, y) => x - y) };
  });
  world.citizens = world.citizens.map((c) => {
    if (!changes.has(c.id)) return c;
    const to = changes.get(c.id) ?? null;
    return to === null
      ? { ...c, workplaceId: null, hiredDay: null, lastChoiceTick: world.tick }
      : { ...c, workplaceId: to, hiredDay: today, ramp: permille(RAMP.newcomer), lastChoiceTick: world.tick };
  });
}

/** Adults well enough to choose. The sick keep what they have until they are back. */
const choosers = (world: WorldView, idleOnly: boolean): CitizenId[] =>
  adults(world).filter((c) => !isSick(c, world.tick) && (!idleOnly || c.workplaceId === null)).map((c) => c.id);

/** Dawn: adults with no job look at the open places. */
export const seekJobs = (world: World): void => chooseJobs(world, choosers(world, true));

/** Month close: every adult reconsiders (M09). */
export const reconsiderJobs = (world: World): void => chooseJobs(world, choosers(world, false));

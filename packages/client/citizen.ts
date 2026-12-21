import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Citizen, CitizenId, LifeEvent, TileId, Trade, UtilityTerm, WorldView } from '@civilarium/contracts';
import { ageInYears, isSick, outings } from '@civilarium/runtime/messages';
import { placeOf } from './cells.ts';
import { amount, buildingNames } from './words.ts';

// The citizen card (GDD section 04): age, home, household, occupation, needs, education and the last three choices
// with the two strongest influences on each. All in words, from the facts the simulation records.

export const tradeNames: Readonly<Record<Trade, string>> = {
  farming: 'farming', fishing: 'fishing', water: 'water carrying', forestry: 'forestry', quarrying: 'quarrying',
  building: 'building', teaching: 'teaching',
};

/** How each utility term reads as a reason for a choice. */
export const reasonNames: Readonly<Record<UtilityTerm, string>> = {
  security: 'more security', income: 'better pay', learning: 'more to learn', relationships: 'closer to others',
  creativity: 'more creative work', travel: 'a shorter walk', switching: 'no change of work', noise: 'a passing whim',
};

export interface Follow {
  readonly id: CitizenId;
  readonly name: string;
  readonly relation: 'child' | 'student';
}

export interface CitizenCard {
  readonly name: string;
  readonly lines: readonly string[];
  /** The last three choices, newest first. */
  readonly choices: readonly string[];
  /** Set once the biography is closed. */
  readonly closed: string | null;
  readonly follow: Follow | null;
}

const citizenOf = (world: WorldView, id: CitizenId): Citizen | undefined => world.citizens.find((c) => c.id === id);
const buildingName = (world: WorldView, id: number): string => {
  const building = world.buildings.find((b) => b.id === id);
  return building ? `the ${buildingNames[building.type].toLowerCase()}` : 'a building now gone';
};

function occupation(world: WorldView, c: Citizen): string {
  const day = dayOfTick(world.tick);
  if (c.study !== null) return `Studying ${tradeNames[c.study.trade]} at ${buildingName(world, c.study.schoolId)}, day ${c.study.days} of 180`;
  if (c.workplaceId !== null) return `Works at ${buildingName(world, c.workplaceId)}`;
  return ageInYears(c, day) < 16 ? 'A child' : 'Looking for work';
}

/** Needs are shared from the hall, so the card reads the village's last closed day. */
function needs(world: WorldView, c: Citizen): string {
  const lastClosed = dayOfTick(world.tick) - (world.tick % TICKS_PER_DAY === TICKS_PER_DAY - 1 ? 0 : 1);
  const short = new Set(world.shortages.filter((s) => dayOfTick(s.tick) === lastClosed).map((s) => s.commodity));
  const fed = short.has('food') ? 'Went hungry yesterday' : 'Ate yesterday';
  const watered = short.has('water') ? 'went thirsty' : 'drank';
  const ill = isSick(c, world.tick) && c.illnessUntil !== null ? `. Ill until day ${dayOfTick(c.illnessUntil)}` : '';
  return `${fed} and ${watered}${ill}`;
}

/** One recorded choice in words: when, what and why, and what it cost. */
export function choiceText(world: WorldView, e: LifeEvent): string {
  const from = e.measurements['from'] ?? 0;
  const to = e.measurements['to'] ?? 0;
  const left = from === 0 ? '' : `left ${buildingName(world, from)} `;
  const went = e.measurements['study'] === 1 ? `to study at ${buildingName(world, to)}` : to === 0 ? 'to stop work' : `to work at ${buildingName(world, to)}`;
  const why = e.terms.map((t) => reasonNames[t.term]).join(' and ');
  const cost = (e.measurements['cost'] ?? 0) > 0 ? ` Cost: ${amount(e.measurements['cost'] ?? 0)} a day.` : '';
  const action = `${left}${went}`;
  return `Day ${dayOfTick(e.tick)}: ${action.charAt(0).toUpperCase()}${action.slice(1)}${why ? `, for ${why}` : ''}.${cost}`;
}

/** Someone to follow once a biography closes: a living child, or else someone who studied where they taught. */
function followOf(world: WorldView, c: Citizen): Follow | null {
  const child = world.citizens.find((x) => x.status === 'living' && x.parentIds.includes(c.id));
  if (child) return { id: child.id, name: child.name, relation: 'child' };
  const taught = new Set(world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === c.id && e.measurements['study'] === 0)
    .map((e) => e.measurements['to'] ?? 0).filter((id) => world.buildings.find((b) => b.id === id)?.type === 'school'));
  const student = world.citizens.find((x) => x.status === 'living' && x.id !== c.id && (
    (x.study !== null && taught.has(x.study.schoolId))
    || world.events.some((e) => e.kind === 'graduation' && e.subjectIds[0] === x.id && taught.has(e.location ?? 0))));
  return student ? { id: student.id, name: student.name, relation: 'student' } : null;
}

export function describeCitizen(world: WorldView, id: CitizenId): CitizenCard | null {
  const c = citizenOf(world, id);
  if (!c) return null;
  const day = dayOfTick(world.tick);
  const home = world.buildings.find((b) => b.id === c.homeId);
  const household = world.households.find((h) => h.id === c.householdId);
  const others = (household?.memberIds ?? []).filter((m) => m !== c.id).map((m) => citizenOf(world, m)?.name ?? '').filter(Boolean);
  const choices = world.events.filter((e) => e.kind === 'job-change' && e.subjectIds[0] === c.id).slice(-3).reverse().map((e) => choiceText(world, e));
  const ending = world.events.find((e) => (e.kind === 'death' || e.kind === 'departure') && e.subjectIds.includes(c.id));
  const closed = c.status === 'living' ? null
    : `${c.status === 'dead' ? 'Died' : 'Left the island'} on day ${ending ? dayOfTick(ending.tick) : day}.`;
  const lines = c.status === 'living'
    ? [
      `Age ${ageInYears(c, day)}`,
      home ? `Lives in the house at ${placeOf(world, home.tileId)}` : 'No home',
      others.length > 0 ? `Household: ${others.join(', ')}` : 'Lives alone',
      occupation(world, c),
      needs(world, c),
      `Education: ${c.education === 0 ? 'none yet' : `${c.education} ${c.education === 1 ? 'course' : 'courses'}`}`,
    ]
    : [`Born on day ${c.birthDay > 0 ? c.birthDay : 'before the founding'}`];
  return { name: c.name, lines, choices, closed, follow: closed === null ? null : followOf(world, c) };
}

/** Where to find a citizen on the map now: where they are walking to, or else their home; nowhere once gone. */
export function whereIs(world: WorldView, id: CitizenId): TileId | null {
  const c = citizenOf(world, id);
  if (!c || c.status !== 'living') return null;
  const out = outings(world).find((o) => o.citizen === id);
  return out?.tiles.at(-1) ?? world.buildings.find((b) => b.id === c.homeId)?.tileId ?? null;
}

/** The citizens a building's panel lists: its workers and students, or a house's residents. */
export function peopleAt(world: WorldView, tile: TileId): readonly Citizen[] {
  const building = world.buildings.find((b) => b.tileId === tile);
  if (!building) return [];
  return world.citizens.filter((c) => c.status === 'living'
    && (building.assignedIds.includes(c.id) || c.study?.schoolId === building.id || c.homeId === building.id));
}


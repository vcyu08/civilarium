import { SCHOOL } from '@civilarium/content';
import { allocateId, firstTickOfDay, gameDay, permille, tick } from '@civilarium/contracts';
import type { Building, BuildingId, Citizen, Tick, Trade, World } from '@civilarium/contracts';
import { addEdge, createVillage, idleAdults, runUntil, seatsAt, tileIdAt, tilePair, villageRules } from '@civilarium/sim-core';
import type { Rules } from '@civilarium/sim-core';
import type { Command, CommandRefusal } from '@civilarium/contracts';
import { expect, test } from 'vitest';
import { die } from '../death.ts';
import { chooseJobs, courseTrade } from '../jobs.ts';
import { peopleProblems } from '../people.ts';
import { advanceCourses, enroll } from '../school.ts';
import { citizenRules } from '../rules.ts';

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const closeOf = (day: number): Tick => tick(firstTickOfDay(gameDay(day)) + 3);

/** Aurel with a school on the path south of the well, as if built there, so every house can walk to it. */
function withSchool(): { world: World; school: Building } {
  const world = createVillage('aurel');
  const at = (q: number, r: number) => {
    const found = tileIdAt(q, r);
    if (found === null) throw new Error('ocean');
    return found;
  };
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const school: Building = { id, type: 'school', tileId: at(0, 2), assignedIds: [], remainder: 0 };
  world.buildings.push(school);
  return { world, school };
}

/** Nell teaches there, from day 1. */
function withTeacher(world: World, school: Building): void {
  const nell = named(world, 'Nell');
  world.citizens = world.citizens.map((c) => (c.id === nell.id ? { ...c, workplaceId: school.id, hiredDay: gameDay(1) } : c));
  world.buildings = world.buildings.map((b) => (b.id === school.id ? { ...b, assignedIds: [nell.id] } : b));
}

/** Only the course clock, so no illness or job choice can disturb a scripted course. */
const coursesOnly: Rules<Command, CommandRefusal> = { plan: villageRules.plan, dayClose: advanceCourses };
const runTo = (world: World, day: number) => runUntil(world, [], firstTickOfDay(gameDay(day)), coursesOnly);

test('the school offers two teaching places and four student places', () => {
  const { school } = withSchool();
  expect(seatsAt(school)).toBe(2);
  expect(SCHOOL.students).toBe(4);
});

test('a student enrolled at the close of day 30 graduates at the close of day 210 with +0.3 skill and one more level', () => {
  const { world, school } = withSchool();
  withTeacher(world, school);
  world.tick = closeOf(30);
  enroll(world, named(world, 'Mira').id, school.id, 'water');
  world.tick = tick(closeOf(30) + 1);
  runTo(world, 210);
  // 179 days done at dawn on day 210; the 180th ends with that day's close.
  expect(named(world, 'Mira').study).toEqual({ schoolId: school.id, trade: 'water', days: 179 });
  runTo(world, 211);
  const mira = named(world, 'Mira');
  expect([mira.study, mira.skill.water, mira.education, mira.graduated]).toEqual([null, 1300, 1, ['water']]);
  expect(peopleProblems(world)).toEqual([]);
});

test('skill is capped at 1.5: Elara, a farmer at 1.3, graduates in farming at 1.5', () => {
  const { world, school } = withSchool();
  withTeacher(world, school);
  const elara = named(world, 'Elara');
  world.citizens = world.citizens.map((c) => (c.id === elara.id ? { ...c, workplaceId: null, hiredDay: null } : c));
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => m !== elara.id) }));
  world.tick = closeOf(30);
  enroll(world, elara.id, school.id, 'farming');
  world.tick = tick(closeOf(30) + 1);
  runTo(world, 211);
  expect(named(world, 'Elara').skill.farming).toBe(1500);
});

test('ten days without a teacher delay graduation by ten days', () => {
  const { world, school } = withSchool();
  withTeacher(world, school);
  world.tick = closeOf(30);
  enroll(world, named(world, 'Mira').id, school.id, 'water');
  world.tick = tick(closeOf(30) + 1);
  runTo(world, 101);
  // Nell is away for days 101 to 110.
  const nell = named(world, 'Nell');
  world.citizens = world.citizens.map((c) => (c.id === nell.id ? { ...c, illnessUntil: firstTickOfDay(gameDay(111)) } : c));
  // Nobody else is idle to cover her.
  for (const name of ['Bram', 'Yara']) die(world, named(world, name).id);
  runTo(world, 220);
  expect(named(world, 'Mira').study?.days).toBe(179);
  runTo(world, 221);
  expect(named(world, 'Mira').graduated).toEqual(['water']);
});

test('a sick student makes no progress', () => {
  const { world, school } = withSchool();
  withTeacher(world, school);
  world.tick = closeOf(30);
  enroll(world, named(world, 'Mira').id, school.id, 'water');
  const mira = named(world, 'Mira');
  world.citizens = world.citizens.map((c) => (c.id === mira.id ? { ...c, illnessUntil: firstTickOfDay(gameDay(41)) } : c));
  world.tick = tick(closeOf(30) + 1);
  runTo(world, 51);
  expect(named(world, 'Mira').study?.days).toBe(10);
});

test('a graduate starts at ramp 0.8 in their trade and 0.6 in any other', () => {
  const { world } = withSchool();
  for (const name of ['Hedda', 'Lena']) die(world, named(world, name).id);
  const yara = named(world, 'Yara');
  const nell = named(world, 'Nell');
  world.citizens = world.citizens.map((c) => (c.id === yara.id ? { ...c, graduated: ['water'], education: 1 } : c.id === nell.id ? { ...c, graduated: ['water'], education: 1 } : c));
  world.citizens = world.citizens.map((c) => (c.id === yara.id ? { ...c, weights: { security: permille(1000), income: permille(0), learning: permille(0), relationships: permille(0), creativity: permille(0) } } : c));
  world.citizens = world.citizens.map((c) => (c.id === nell.id ? { ...c, weights: { security: permille(0), income: permille(0), learning: permille(0), relationships: permille(0), creativity: permille(1000) } } : c));
  die(world, named(world, 'Bram').id);
  chooseJobs(world, [yara.id, nell.id]);
  const at = (c: Citizen) => world.buildings.find((b) => b.id === named(world, c.name).workplaceId)?.type;
  expect([at(yara), named(world, 'Yara').ramp]).toEqual(['well', 800]);
  expect([at(nell), named(world, 'Nell').ramp]).toEqual(['hall', 600]);
});

test('a student studies the trade of the job they score highest, among trades not yet at 1.5', () => {
  const { world } = withSchool();
  // Elara's weights favor learning and creativity: teaching scores best for her.
  expect(courseTrade(named(world, 'Elara'))).toBe('teaching');
  const capped = { ...named(world, 'Elara'), skill: { ...named(world, 'Elara').skill, teaching: permille(1500) } };
  expect(courseTrade(capped)).not.toBe('teaching');
});

test('children from 10 and adults may choose to study; students are not job seekers', () => {
  const { world, school } = withSchool();
  const learner = { security: permille(0), income: permille(0), learning: permille(1000), relationships: permille(0), creativity: permille(0) };
  world.citizens = world.citizens.map((c) => (['Nell', 'Mira', 'Tam'].includes(c.name) ? { ...c, weights: learner } : c));
  const before = idleAdults(world).length;
  chooseJobs(world, ['Nell', 'Mira', 'Tam'].map((name) => named(world, name).id));
  expect(named(world, 'Nell').study?.schoolId).toBe(school.id);
  expect(named(world, 'Mira').study?.schoolId).toBe(school.id);
  // Tam is 9.
  expect(named(world, 'Tam').study).toBeNull();
  expect(idleAdults(world).length).toBe(before - 1);
  expect(peopleProblems(world)).toEqual([]);
});

test('student places are limited to four', () => {
  const { world, school } = withSchool();
  const learner = { security: permille(0), income: permille(0), learning: permille(1000), relationships: permille(0), creativity: permille(0) };
  const keen = ['Nell', 'Yara', 'Bram', 'Mira', 'Sella', 'Kit'];
  world.citizens = world.citizens.map((c) => (keen.includes(c.name) ? { ...c, weights: learner } : c));
  chooseJobs(world, keen.map((name) => named(world, name).id));
  expect(world.citizens.filter((c) => c.study?.schoolId === school.id).length).toBe(4);
});

test('loads reject a student with a job, a course at a building that is not a school, and more students than places', () => {
  const { world, school } = withSchool();
  world.tick = closeOf(30);
  enroll(world, named(world, 'Mira').id, school.id, 'water');
  const mira = named(world, 'Mira');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  const wrong = { ...world, citizens: world.citizens.map((c) => (c.id === mira.id ? { ...c, study: { schoolId: farm.id, trade: 'water' as Trade, days: 0 } } : c)) };
  expect(peopleProblems(wrong)).toContain(`citizen ${mira.id} studies at building ${farm.id}, which is not a school`);
  const crowded = { ...world, citizens: world.citizens.map((c) => (c.status === 'living' && c.workplaceId === null && c.id !== mira.id ? { ...c, study: { schoolId: school.id, trade: 'water' as Trade, days: 0 } } : c)) };
  expect(peopleProblems(crowded)).toContain(`school ${school.id} has more than ${SCHOOL.students} students`);
  const working = { ...world, citizens: world.citizens.map((c) => (c.name === 'Elara' ? { ...c, study: { schoolId: school.id, trade: 'water' as Trade, days: 0 } } : c)) };
  expect(peopleProblems(working)).toContain(`citizen ${named(world, 'Elara').id} studies and has a job`);
});

test('in the game, courses advance at day close', () => {
  const { world, school } = withSchool();
  withTeacher(world, school);
  world.tick = closeOf(30);
  enroll(world, named(world, 'Mira').id, school.id, 'water');
  world.tick = tick(closeOf(30) + 1);
  runUntil(world, [], firstTickOfDay(gameDay(36)), citizenRules);
  expect(named(world, 'Mira').study?.days).toBe(5);
});

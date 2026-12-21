import { dayOfTick, TRADES } from '@civilarium/contracts';
import type { BuildingId, CitizenId, Trade, World } from '@civilarium/contracts';
import { addKnowledge, isSick, KNOWLEDGE, livingCitizens, SCHOOL, shiftsAt } from '@civilarium/sim-core';
import { record } from './events.ts';

// M14 courses. A course counts student-days, so it advances only on days the student is well and a teacher is at
// the school, a covering adult included (Phase 2 decision 7).

/** Starts a course: the student leaves any job, and the course begins at the next day close. */
export function enroll(world: World, citizenId: CitizenId, schoolId: BuildingId, trade: Trade): void {
  world.buildings = world.buildings.map((b) => ({ ...b, assignedIds: b.assignedIds.filter((m) => m !== citizenId) }));
  world.citizens = world.citizens.map((c) => (c.id === citizenId
    ? { ...c, workplaceId: null, hiredDay: null, study: { schoolId, trade, days: 0 }, lastChoiceTick: world.tick }
    : c));
}

/** Day close: each well student at a school with a teacher present gains a day; the 180th graduates them. */
export function advanceCourses(world: World): void {
  const taught = new Set<BuildingId>(world.buildings.filter((b) => b.type === 'school' && shiftsAt(world, b).length > 0).map((b) => b.id));
  const learning = new Set<CitizenId>(livingCitizens(world)
    .filter((c) => c.study !== null && taught.has(c.study.schoolId) && !isSick(c, world.tick)).map((c) => c.id));
  if (learning.size === 0) return;
  const graduating = world.citizens.filter((c) => learning.has(c.id) && c.study !== null && c.study.days + 1 >= SCHOOL.courseDays);
  world.citizens = world.citizens.map((c) => {
    if (!learning.has(c.id) || c.study === null) return c;
    const days = c.study.days + 1;
    if (days < SCHOOL.courseDays) return { ...c, study: { ...c.study, days } };
    const { trade } = c.study;
    return {
      ...c,
      study: null,
      skill: { ...c.skill, [trade]: Math.min(SCHOOL.maxSkill, c.skill[trade] + SCHOOL.skillGain) },
      education: Math.min(SCHOOL.maxEducation, c.education + 1),
      graduated: [...c.graduated, trade],
    };
  });
  for (const c of graduating) {
    const after = world.citizens.find((x) => x.id === c.id);
    if (!after || c.study === null) continue;
    record(world, 'graduation', [c.id], {
      location: c.study.schoolId, measurements: { trade: TRADES.indexOf(c.study.trade), skill: after.skill[c.study.trade], education: after.education },
    });
    // M14 and Phase 3 Task 3: each graduation adds 5 knowledge.
    addKnowledge(world, `graduation:${c.id}`, 'external:graduation', KNOWLEDGE.perGraduation);
  }
}

/** A school's student places: the four of GDD section 03, and one more while a teacher's offer lasts (Phase 4 Task 7). */
export function studentPlaces(world: { readonly tick: World['tick']; readonly extraPlaces: World['extraPlaces'] }, schoolId: BuildingId): number {
  const today = dayOfTick(world.tick);
  return SCHOOL.students + world.extraPlaces.filter((p) => p.schoolId === schoolId && p.untilDay >= today).length;
}

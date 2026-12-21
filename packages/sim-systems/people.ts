import { BENEFITS, TRADES } from '@civilarium/contracts';
import type { Citizen, WorldView } from '@civilarium/contracts';
import {  } from '@civilarium/sim-core';
import { studentPlaces } from './school.ts';

const inRange = (value: number, low: number, high: number): boolean => value >= low && value <= high;

/** TDD section 02: IDs never recycle, so each is unique across every kind of record and below the cursor. */
function idProblems(world: WorldView): string[] {
  const ids = [
    ...world.map.tiles.map((t) => t.id), ...world.buildings.map((b) => b.id), ...world.edges.map((e) => e.id),
    ...world.queue.map((p) => p.id), ...world.citizens.map((c) => c.id), ...world.households.map((h) => h.id),
    ...world.events.map((e) => e.id),
  ].sort((a, b) => a - b);
  const problems: string[] = [];
  ids.forEach((value, i) => {
    if (value === ids[i - 1]) problems.push(`duplicate id ${value}`);
  });
  for (const value of [...world.citizens.map((c) => c.id), ...world.households.map((h) => h.id), ...world.events.map((e) => e.id)]) {
    if (value >= world.nextId) problems.push(`id ${value} is not below nextId`);
  }
  return problems;
}

/** M14 and M09 ranges. */
function valueProblems(c: Citizen): string[] {
  const problems: string[] = [];
  if (!TRADES.every((trade) => inRange(c.skill[trade], 500, 1500))) problems.push(`citizen ${c.id} has skill outside 500 to 1500`);
  if (!inRange(c.ramp, 600, 1000)) problems.push(`citizen ${c.id} has ramp outside 600 to 1000`);
  if (!inRange(c.education, 0, 3)) problems.push(`citizen ${c.id} has education outside 0 to 3`);
  const weights = BENEFITS.map((benefit) => c.weights[benefit]);
  if (weights.some((w) => w < 0) || weights.reduce((sum, w) => sum + w, 0) !== 1000) {
    problems.push(`citizen ${c.id} has weights that do not sum to 1000`);
  }
  return problems;
}

/**
 * Everything wrong with the citizens and households of a world, or nothing. TDD section 02 has saves rejected on
 * duplicate IDs and broken references, so a load runs this before play. Problems are listed in a fixed order.
 */
export function peopleProblems(world: WorldView): string[] {
  const problems = idProblems(world);
  const sorted = (ids: readonly number[]) => ids.every((value, i) => i === 0 || value > (ids[i - 1] ?? value));
  if (!sorted(world.citizens.map((c) => c.id))) problems.push('citizens are not in ID order');
  if (!sorted(world.households.map((h) => h.id))) problems.push('households are not in ID order');

  const buildings = new Map(world.buildings.map((b) => [b.id, b]));
  const citizens = new Map(world.citizens.map((c) => [c.id, c]));
  const households = new Map(world.households.map((h) => [h.id, h]));
  const isHouse = (buildingId: number | null) => buildingId !== null && buildings.get(buildingId as never)?.type === 'house';
  const hasAccount = (account: string) => Object.hasOwn(world.accounts, account);

  for (const c of world.citizens) {
    const living = c.status === 'living';
    if (c.name.trim() === '') problems.push(`citizen ${c.id} has no name`);
    if (!households.has(c.householdId)) problems.push(`citizen ${c.id} has no household`);
    if (c.parentIds.some((p) => p === c.id || !citizens.has(p))) problems.push(`citizen ${c.id} has a missing parent`);
    if (!hasAccount(c.walletId)) problems.push(`citizen ${c.id} has no wallet`);
    if (living && !isHouse(c.homeId)) problems.push(`citizen ${c.id} has no home`);
    if (!living && (c.homeId !== null || c.workplaceId !== null)) problems.push(`citizen ${c.id} is not living but has a home or job`);
    if (c.study !== null && buildings.get(c.study.schoolId)?.type !== 'school') {
      problems.push(`citizen ${c.id} studies at building ${c.study.schoolId}, which is not a school`);
    }
    if (c.study !== null && c.workplaceId !== null) problems.push(`citizen ${c.id} studies and has a job`);
    if (c.workplaceId !== null && c.hiredDay === null) problems.push(`citizen ${c.id} has a job but no hire day`);
    if (c.workplaceId === null && c.hiredDay !== null) problems.push(`citizen ${c.id} has a hire day but no job`);
    if (c.workplaceId !== null && !buildings.get(c.workplaceId)?.assignedIds.includes(c.id)) {
      problems.push(`citizen ${c.id} works at building ${c.workplaceId}, which does not list them`);
    }
    problems.push(...valueProblems(c));
  }

  const listed = new Set<number>();
  for (const b of world.buildings) {
    for (const worker of b.assignedIds) {
      if (listed.has(worker)) problems.push(`citizen ${worker} is listed in two buildings`);
      listed.add(worker);
      if (citizens.get(worker)?.workplaceId !== b.id) problems.push(`building ${b.id} lists citizen ${worker}, who does not work there`);
    }
  }

  for (const b of world.buildings.filter((x) => x.type === 'school')) {
    const students = world.citizens.filter((c) => c.status === 'living' && c.study?.schoolId === b.id).length;
    if (students > studentPlaces(world, b.id)) problems.push(`school ${b.id} has more than ${studentPlaces(world, b.id)} students`);
  }

  for (const h of world.households) {
    for (const member of h.memberIds) {
      const c = citizens.get(member);
      if (c?.householdId !== h.id || c.status !== 'living') {
        problems.push(`household ${h.id} lists citizen ${member}, who is not a living member`);
      }
    }
    if (h.dwellingId === null ? h.memberIds.length > 0 : !isHouse(h.dwellingId)) problems.push(`household ${h.id} has no dwelling`);
    if (!hasAccount(h.inventoryId)) problems.push(`household ${h.id} has no inventory`);
  }
  for (const c of world.citizens) {
    if (c.status === 'living' && !households.get(c.householdId)?.memberIds.includes(c.id)) {
      problems.push(`citizen ${c.id} is living but not a member of their household`);
    }
  }
  return problems;
}

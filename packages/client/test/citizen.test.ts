import { expect, test } from 'vitest';
import type { Citizen, World } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import { die, record } from '@civilarium/sim-systems';
import { describeCitizen, peopleAt, whereIs } from '../citizen.ts';
import { elarasIsland } from './story.ts';

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const tileOf = (world: World, type: string) => world.buildings.find((b) => b.type === type)?.tileId;

test("Elara's card on day 1: age, home, household, work, needs and education", () => {
  const world = createVillage('aurel');
  const card = describeCitizen(world, named(world, 'Elara').id);
  expect(card?.name).toBe('Elara');
  expect(card?.lines).toEqual([
    'Age 34', expect.stringMatching(/^Lives in the house at Row \d+, cell \d+$/), 'Household: Corin, Mira, Tam', 'Works at the farm',
    'Ate yesterday and drank', 'Education: none yet',
  ]);
  expect(card?.choices).toEqual([]);
  expect(card?.closed).toBeNull();
});

test('after her move the card shows the course and the choice, with its two reasons and its cost', () => {
  const { world } = elarasIsland(31);
  const card = describeCitizen(world, named(world, 'Elara').id);
  expect(card?.lines).toContain('Studying teaching at the school, day 0 of 180');
  expect(card?.choices).toEqual(['Day 30: Left the farm to study at the school, for more to learn and more creative work. Cost: 4.666 a day.']);
});

test('the card keeps the last three choices, newest first', () => {
  const world = createVillage('aurel');
  const elara = named(world, 'Elara');
  const farm = world.buildings.find((b) => b.type === 'farm')?.id ?? 0;
  for (const day of [1, 2, 3, 4]) {
    world.tick = (day - 1) * 4 as World['tick'];
    record(world, 'job-change', [elara.id], { measurements: { from: 0, to: farm, study: 0, cost: 0 }, terms: [{ term: 'security', value: 1 }] });
  }
  const card = describeCitizen(world, elara.id);
  expect(card?.choices.map((text) => text.slice(0, 6))).toEqual(['Day 4:', 'Day 3:', 'Day 2:']);
  expect(card?.choices[0]).toBe('Day 4: To work at the farm, for more security.');
});

test('Elara is found at the farm, then at the school; the sick at home; the gone nowhere', () => {
  const before = elarasIsland();
  expect(whereIs(before.world, named(before.world, 'Elara').id)).toBe(tileOf(before.world, 'farm'));
  const { world, school } = elarasIsland(31);
  expect(whereIs(world, named(world, 'Elara').id)).toBe(school.tileId);
  const corin = named(world, 'Corin');
  world.citizens = world.citizens.map((c) => (c.id === corin.id ? { ...c, illnessUntil: (world.tick + 40) as World['tick'] } : c));
  expect(whereIs(world, corin.id)).toBe(world.buildings.find((b) => b.id === corin.homeId)?.tileId);
  expect(whereIs(world, named(world, 'Bram').id)).toBeNull();
});

test('a building lists its workers and students; a house its residents', () => {
  const { world, school } = elarasIsland(31);
  expect(peopleAt(world, school.tileId).map((c) => c.name)).toEqual(expect.arrayContaining(['Elara', 'Yara']));
  const farm = tileOf(world, 'farm');
  expect(farm && peopleAt(world, farm).map((c) => c.name)).toEqual(['Corin', 'Joss', 'Odo']);
});

test('a death closes the biography and offers a child to follow', () => {
  const world = createVillage('aurel');
  world.tick = 400 as World['tick'];
  die(world, named(world, 'Elara').id);
  const card = describeCitizen(world, named(world, 'Elara').id);
  expect(card?.closed).toBe('Died on day 101.');
  expect(card?.follow).toEqual({ id: named(world, 'Mira').id, name: 'Mira', relation: 'child' });
});

test('a teacher with no children offers a student instead', () => {
  const { world, school } = elarasIsland(31);
  const yara = named(world, 'Yara');
  record(world, 'job-change', [yara.id], { measurements: { from: 0, to: school.id, study: 0, cost: 0 } });
  die(world, yara.id);
  expect(describeCitizen(world, yara.id)?.follow).toEqual({ id: named(world, 'Elara').id, name: 'Elara', relation: 'student' });
});

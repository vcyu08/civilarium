import { expect, test } from 'vitest';
import { dayOfTick, tick } from '@civilarium/contracts';
import type { Citizen, World } from '@civilarium/contracts';
import { ageInYears, createVillage, isSick, outings, sickHomes } from '../index.ts';

// Phase 2 Task 12: everyone who is out is somewhere a card can name. GDD section 04, appearance table.

const named = (world: World, name: string): Citizen => {
  const found = world.citizens.find((c) => c.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};
const building = (world: World, type: string) => world.buildings.find((b) => b.type === type);

test('on day 1 every living resident is out exactly once: workers, the crew, idle adults and children', () => {
  const world = createVillage('aurel');
  const out = outings(world);
  const living = world.citizens.filter((c) => c.status === 'living').map((c) => c.id);
  expect(out.map((o) => o.citizen).sort((a, b) => a - b)).toEqual(living);
  const kinds = new Map(out.map((o) => [o.citizen, o.kind]));
  expect(kinds.get(named(world, 'Elara').id)).toBe('work');
  expect(kinds.get(named(world, 'Tam').id)).toBe('play');
  for (const o of out) {
    const c = world.citizens.find((x) => x.id === o.citizen);
    if (!c) throw new Error('unknown');
    expect(o.tiles[0]).toBe(world.buildings.find((b) => b.id === c.homeId)?.tileId);
    if (o.kind === 'play') expect(ageInYears(c, dayOfTick(world.tick))).toBeLessThan(16);
    if (o.kind === 'idle') expect(o.building).toBe(building(world, 'hall')?.id);
  }
});

test('the crew walks to the work in hand, and back to the hall when there is none', () => {
  const world = createVillage('aurel');
  const crew = building(world, 'hall')?.assignedIds ?? [];
  expect(crew.length).toBeGreaterThan(0);
  for (const o of outings(world).filter((x) => crew.includes(x.citizen))) {
    expect(o.kind).toBe('crew');
    expect(o.tiles.at(-1)).toBe(building(world, 'hall')?.tileId);
  }
  const site = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id) && t.id === 30);
  if (!site) throw new Error('no site');
  world.queue.push({ id: 900 as never, state: 'active', crewDays: 4, type: 'house', tileId: site.id });
  world.edges.push({ endpoints: [building(world, 'hall')?.tileId ?? site.id, site.id], mode: 'path', reopenDay: null } as never);
  const going = outings(world).filter((x) => x.kind === 'crew');
  expect(going.length).toBe(crew.length);
});

test('the sick stay home and their door shows a cloth', () => {
  const world = createVillage('aurel');
  const elara = named(world, 'Elara');
  world.citizens = world.citizens.map((c) => (c.id === elara.id ? { ...c, illnessUntil: tick(world.tick + 40) } : c));
  expect(isSick(named(world, 'Elara'), world.tick)).toBe(true);
  expect(outings(world).some((o) => o.citizen === elara.id)).toBe(false);
  expect(sickHomes(world)).toEqual([world.buildings.find((b) => b.id === elara.homeId)?.tileId]);
});

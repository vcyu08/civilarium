import { allocateId, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Building, BuildingId, World } from '@civilarium/contracts';
import { addEdge, createVillage, runUntil, tileIdAt, tilePair } from '@civilarium/sim-core';
import { citizenRules, die } from '@civilarium/sim-systems';

const at = (q: number, r: number) => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};

/**
 * Elara's story: Aurel with a school just south of the well, where Yara teaches. Bram and Nell have gone, so the
 * school is Elara's best choice at the first month close, and nobody idle takes her place at the farm.
 */
export function elarasIsland(throughDay = 1): { world: World; school: Building } {
  const world = createVillage('aurel');
  for (const r of [1, 2]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const yara = world.citizens.find((c) => c.name === 'Yara');
  if (!yara) throw new Error('no Yara');
  const school: Building = { id, type: 'school', tileId: at(0, 2), assignedIds: [yara.id], remainder: 0 };
  world.buildings.push(school);
  world.citizens = world.citizens.map((c) => (c.id === yara.id ? { ...c, workplaceId: id, hiredDay: gameDay(1) } : c));
  for (const name of ['Bram', 'Nell']) {
    const c = world.citizens.find((x) => x.name === name);
    if (c) die(world, c.id);
  }
  if (throughDay > 1) runUntil(world, [], firstTickOfDay(gameDay(throughDay)), citizenRules);
  return { world, school };
}

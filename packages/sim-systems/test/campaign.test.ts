import { units } from '@civilarium/contracts';
import type { BuildingId, Command, Founding, TileId, World } from '@civilarium/contracts';
import { applyCommand, balance, campaignRulesHash, createVillage, currentRulesFor, foundingOf, HALL, knownFromStart, rulesHash } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { demolitionPreview } from '../demolition.ts';
import { peopleProblems } from '../people.ts';
import { citizenRules } from '../rules.ts';

// Phase 9 Task 3 (decisions 1 and 2): a later settlement lands among the earlier one's ruins. A ruin occupies its cell;
// clearing it is a demolition that pays back half its materials (approved). Archives keeps every discovery; without it
// none carry over.

/** Two free cells of Aurel, away from the starting buildings. */
const freeCells = (world: World): [TileId, TileId] => {
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const [a, b] = world.map.tiles.filter((t) => t.terrain === 'grass' && !taken.has(t.id)).map((t) => t.id);
  if (a === undefined || b === undefined) throw new Error('no free grass');
  return [a, b];
};

/** The first settlement after it built a house and a farm, with or without Archives known. */
function firstSettlement(archives: boolean): World {
  const world = createVillage('aurel');
  knownFromStart(world, archives ? ['writing', 'academy', 'archives'] : ['writing', 'tools']);
  const [a, b] = freeCells(world);
  const nextId = (): BuildingId => world.nextId as unknown as BuildingId;
  world.buildings.push({ id: nextId(), type: 'house', tileId: a, assignedIds: [], remainder: 0 });
  world.nextId = (world.nextId + 1) as World['nextId'];
  world.buildings.push({ id: nextId(), type: 'farm', tileId: b, assignedIds: [], remainder: 0 });
  world.nextId = (world.nextId + 1) as World['nextId'];
  return world;
}

const demolish = (world: World, buildingId: BuildingId, tileRevision?: number) => {
  const tileId = world.campaign?.ruins.find((r) => r.id === buildingId)?.tileId ?? 1;
  return applyCommand(world, {
    type: 'Demolish', seq: world.lastSequence + 1, tick: world.tick, buildingId, tileRevision: tileRevision ?? world.tileRevisions[tileId - 1] ?? 0,
  } as Command, citizenRules);
};

test('the founding record names the buildings the first settlement put up, by cell, and the discoveries in order', () => {
  const first = firstSettlement(true);
  const [a, b] = freeCells(createVillage('aurel'));
  const founding = foundingOf(first, 2);
  expect(founding).toEqual({
    settlement: 2,
    ruins: [{ type: 'house', tileId: a }, { type: 'farm', tileId: b }].sort((x, y) => x.tileId - y.tileId),
    discoveries: ['writing', 'academy', 'archives'],
  });
  // The starting buildings stand again where they stood, so they are not ruins; neither is the hall.
  expect(founding.ruins.some((r) => r.type === 'house' && first.map.sites.some((s) => s.tileId === r.tileId))).toBe(false);
});

test('a later settlement starts among the ruins, under the campaign rules; a first settlement is an island game as before', () => {
  const plain = createVillage('aurel');
  expect(plain.campaign).toBeUndefined();
  expect(plain.rulesHash).toBe(rulesHash);
  const founding = foundingOf(firstSettlement(false), 2);
  const second = createVillage('aurel', { founding });
  expect(second.rulesHash).toBe(campaignRulesHash);
  expect(currentRulesFor(second)).toBe(campaignRulesHash);
  expect(campaignRulesHash).not.toBe(rulesHash);
  expect(second.campaign?.settlement).toBe(2);
  expect(second.campaign?.ruins.map(({ type, tileId }) => ({ type, tileId }))).toEqual(founding.ruins);
  // Each ruin has an ID of its own, after the starting buildings', in cell order.
  const ids = second.campaign?.ruins.map((r) => r.id) ?? [];
  expect(ids).toEqual([...ids].sort((x, y) => x - y));
  expect(Math.min(...ids)).toBeGreaterThan(Math.max(...second.buildings.map((b) => b.id)));
  // Ruins stand empty: no one lives or works in them, and the starting village is the same.
  expect(second.buildings).toEqual(plain.buildings.map((b) => ({ ...b })));
  expect(second.citizens.length).toBe(plain.citizens.length);
  expect(peopleProblems(second)).toEqual([]);
});

test('a ruin on a starting site is not carried, nor anything on a cell a starting building takes again', () => {
  const plain = createVillage('aurel');
  const site = plain.map.sites[0];
  if (!site) throw new Error('no site');
  const founding: Founding = { settlement: 2, ruins: [{ type: 'quarry', tileId: site.tileId }], discoveries: [] };
  expect(createVillage('aurel', { founding }).campaign?.ruins).toEqual([]);
});

test('with Archives every discovery carries over and research starts afresh; without it none do', () => {
  const kept = createVillage('aurel', { founding: foundingOf(firstSettlement(true), 2) });
  expect(kept.discoveries.map((d) => d.project)).toEqual(['writing', 'academy', 'archives']);
  expect(kept.discoveries.every((d) => d.tick === 0)).toBe(true);
  expect(kept.research).toBeNull();
  const lost = createVillage('aurel', { founding: foundingOf(firstSettlement(false), 2) });
  expect(lost.discoveries).toEqual([]);
});

test('a ruin occupies its cell: nothing can be planned there until it is cleared', () => {
  const world = createVillage('aurel', { founding: foundingOf(firstSettlement(false), 2) });
  const ruin = world.campaign?.ruins[0];
  if (!ruin) throw new Error('no ruin');
  const place = (on: World) => applyCommand(on, {
    type: 'PlaceBuilding', seq: on.lastSequence + 1, tick: on.tick, recipe: 'farm', tileId: ruin.tileId, tileRevision: on.tileRevisions[ruin.tileId - 1] ?? 0,
  } as Command, citizenRules);
  expect(place(world)).toEqual({ ok: false, reason: 'occupied' });
  expect(demolish(world, ruin.id)).toEqual({ ok: true });
  // Cleared, the cell answers as it does on an island that never had a ruin there: this one has no path to the hall.
  const plain = createVillage('aurel');
  plain.tileRevisions[ruin.tileId - 1] = world.tileRevisions[ruin.tileId - 1] ?? 0;
  expect(place(world)).toEqual(place(plain));
  expect(place(world)).toEqual({ ok: false, reason: 'no-path-access' });
});

test('clearing a ruin pays back half its materials (approved) through the ledger, and a stale cell is refused', () => {
  const world = createVillage('aurel', { founding: foundingOf(firstSettlement(false), 2) });
  const farm = world.campaign?.ruins.find((r) => r.type === 'farm');
  const house = world.campaign?.ruins.find((r) => r.type === 'house');
  if (!farm || !house) throw new Error('no ruins');
  // A farm costs 12 wood and 2 stone: half is 6 wood and 1 stone. A house costs 10 wood and 2 stone: 5 and 1.
  expect(demolitionPreview(world, farm.id)).toEqual({ back: { wood: units(6), stone: units(1) }, jobs: [], students: [], moves: [], leaves: [] });
  expect(demolish(world, house.id, 7)).toEqual({ ok: false, reason: 'stale-tile' });
  const [wood, stone] = [balance(world, HALL, 'wood'), balance(world, HALL, 'stone')];
  const tileRevision = world.tileRevisions[farm.tileId - 1] ?? 0;
  expect(demolish(world, farm.id)).toEqual({ ok: true });
  expect([balance(world, HALL, 'wood') - wood, balance(world, HALL, 'stone') - stone]).toEqual([units(6), units(1)]);
  const cause = `command:${world.lastSequence}`;
  expect(world.ledger.slice(-2).map((t) => [t.causeId, t.source, t.destination, t.commodity, t.quantity])).toEqual([
    [cause, 'external:demolition', HALL, 'wood', units(6)], [cause, 'external:demolition', HALL, 'stone', units(1)],
  ]);
  expect(world.campaign?.ruins.some((r) => r.id === farm.id)).toBe(false);
  expect(world.tileRevisions[farm.tileId - 1]).toBe(tileRevision + 1);
  // Cleared once is cleared.
  expect(demolish(world, farm.id, tileRevision + 1)).toEqual({ ok: false, reason: 'unknown-building' });
});

test("a ruin left standing is carried to the settlement after, with the buildings put up since", () => {
  const second = createVillage('aurel', { founding: foundingOf(firstSettlement(false), 2) });
  const founding = foundingOf(second, 3);
  expect(founding.settlement).toBe(3);
  expect(founding.ruins).toEqual(second.campaign?.ruins.map(({ type, tileId }) => ({ type, tileId })));
});

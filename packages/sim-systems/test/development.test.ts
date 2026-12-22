import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { id, milliunits } from '@civilarium/contracts';
import type { Command, EdgeId, TileId, World } from '@civilarium/contracts';
import { applyCommand, createVillage, tilePair, developChance, developmentDraws, planPlacement, proposeDevelopment, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '../index.ts';

// Phase 8 Task 8 (decision 9; TDD M06, prototype form): in a rival game, zoned vacant cells raise house proposals each
// month by p = clamp(0.08n + 0.30h − 0.15, 0, 0.6), read from a frozen copy of the land. You confirm one, and it is
// paid for and built like any house. Chances are in thousandths.

const zone = (world: World, tileId: TileId, zoned = true): Command => ({
  type: 'ZoneCell', seq: world.lastSequence + 1, tick: world.tick, tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0, zoned,
});
const answer = (world: World, proposalId: number, accept: boolean): Command => ({ type: 'AnswerDevelopment', seq: world.lastSequence + 1, tick: world.tick, proposalId, accept });
/** Vacant land cells beside a building, where a house could stand. */
const besideVillage = (world: World): TileId[] => world.map.tiles.filter((t) =>
  !world.buildings.some((b) => b.tileId === t.id) && t.neighbors.some((n) => world.buildings.some((b) => b.tileId === n))).map((t) => t.id);

test('the TDD\'s chance: 0.08 a developed neighbor, 0.30 at full unmet housing, less 0.15, between 0 and 0.6', () => {
  expect(developChance(0, 0)).toBe(0);
  // 0.16 − 0.15 = 0.01.
  expect(developChance(2, 0)).toBe(10);
  // 0.24 + 0.30 − 0.15 = 0.39; half the residents without a bed: 0.24 + 0.15 − 0.15 = 0.24.
  expect(developChance(3, 1000)).toBe(390);
  expect(developChance(3, 500)).toBe(240);
  // 0.48 + 0.30 − 0.15 = 0.63, capped at 0.6.
  expect(developChance(6, 1000)).toBe(600);
});

test('zoning is for a rival game, and only for a vacant cell; it can be undone', () => {
  const island = createVillage('aurel');
  expect(applyCommand(island, zone(island, besideVillage(island)[0] ?? (1 as TileId)), citizenRules)).toEqual({ ok: false, reason: 'no-development' });
  const world = createVillage('aurel', { rival: true });
  const [free] = besideVillage(world);
  if (free === undefined) throw new Error('no vacant cell beside the village');
  expect(applyCommand(world, zone(world, free), citizenRules)).toEqual({ ok: true });
  expect(world.development?.zoned).toEqual([free]);
  const taken = world.buildings[0]?.tileId ?? (1 as TileId);
  expect(applyCommand(world, zone(world, taken), citizenRules)).toEqual({ ok: false, reason: 'occupied' });
  expect(applyCommand(world, zone(world, free, false), citizenRules)).toEqual({ ok: true });
  expect(world.development?.zoned).toEqual([]);
});

/**
 * On Aurel held on course nobody lacks a bed, so h = 0 and few cells reach a chance at all. These tests apply the rule
 * to a world under housing pressure: half its residents without a bed, every cell where a house could stand zoned. The
 * month-close tick, which keys each cell's draw, is stepped until a draw comes up.
 */
function pressured(): World {
  const world = createVillage('aurel', { rival: true });
  // Paths from every building out to each land neighbor, as a player would lay them, so houses there reach the hall.
  const [path] = world.edges;
  if (!path) throw new Error('no path to copy');
  let next = 9000;
  for (const building of world.buildings) {
    for (const n of world.map.tiles[building.tileId - 1]?.neighbors ?? []) {
      if (n === null || world.edges.some((e) => e.endpoints.includes(n) && e.endpoints.includes(building.tileId))) continue;
      next += 1;
      world.edges.push({ ...path, id: id<EdgeId>(next), endpoints: tilePair(building.tileId, n) });
    }
  }
  for (const cell of world.map.tiles.map((t) => t.id)) {
    const command = zone(world, cell);
    if (planPlacement(world, { type: 'PlaceBuilding', seq: 0, tick: world.tick, tileId: cell, tileRevision: world.tileRevisions[cell - 1] ?? 0, recipe: 'house' }).ok) {
      applyCommand(world, command, citizenRules);
    }
  }
  const living = world.citizens.filter((c) => c.status === 'living');
  world.citizens = world.citizens.map((c) => (living.indexOf(c) % 2 === 0 ? { ...c, homeId: null } : c));
  if ((world.development?.zoned.length ?? 0) === 0) throw new Error('no cell can take a house');
  for (let month = 1; month <= 600; month += 1) {
    world.tick = tick(firstTickOfDay(gameDay(month * 30)) + 3);
    if (developmentDraws(world).some((d) => d.drawn)) return world;
  }
  throw new Error('no draw came up in 600 months');
}

test('a month close raises at most one proposal: the best drawn cell by chance, then ID; nothing is built by it', () => {
  const world = pressured();
  const before = { buildings: world.buildings.length, queue: world.queue.length, ledger: world.ledger.length };
  const draws = developmentDraws(world);
  // Half the residents unhoused: h = 0.5, so a cell beside n buildings has 0.08n + 0.15 − 0.15 = 0.08n.
  for (const d of draws) {
    const tile = world.map.tiles[d.tileId - 1];
    const n = tile?.neighbors.filter((id) => id !== null && world.buildings.some((b) => b.tileId === id)).length ?? 0;
    expect(d.chance).toBe(Math.min(600, 80 * n));
  }
  proposeDevelopment(world);
  const best = draws.filter((d) => d.drawn).sort((a, b) => b.chance - a.chance || a.tileId - b.tileId)[0];
  expect(world.development?.proposals.map((p) => [p.tileId, p.chance])).toEqual([[best?.tileId, best?.chance]]);
  expect(world.development?.lastDraws).toEqual(draws);
  expect([world.buildings.length, world.queue.length, world.ledger.length]).toEqual([before.buildings, before.queue, before.ledger]);
  // While one waits, no other is raised.
  world.tick = tick(world.tick + 30 * 4);
  proposeDevelopment(world);
  expect(world.development?.proposals).toHaveLength(1);
});

test('reversing the zoned cells\' order changes no draw, no proposal and no state', { timeout: 60_000 }, () => {
  const run = (reverse: boolean) => {
    const world = createVillage('aurel', { rival: true });
    const cells = besideVillage(world);
    for (const cell of reverse ? [...cells].reverse() : cells) applyCommand(world, zone(world, cell), citizenRules);
    runUntil(world, [], tick(firstTickOfDay(gameDay(360))), citizenRules);
    return world;
  };
  const [a, b] = [run(false), run(true)];
  expect(a.development?.lastDraws).toEqual(b.development?.lastDraws);
  expect(developmentDraws(a)).toEqual(developmentDraws(b));
  expect(a.development?.proposals).toEqual(b.development?.proposals);
  // The zoned list is held sorted, so even the order the player zoned in leaves no trace.
  expect(stateHash(a)).toBe(stateHash(b));
});

test('confirming pays the house\'s materials and queues it; declining builds nothing; nothing is built unpaid', () => {
  const proposed = () => {
    const world = pressured();
    proposeDevelopment(world);
    const proposal = world.development?.proposals[0];
    if (!proposal) throw new Error('no proposal');
    return { world, proposal };
  };
  const accepted = proposed();
  const entries = accepted.world.ledger.length;
  expect(applyCommand(accepted.world, answer(accepted.world, accepted.proposal.id, true), citizenRules)).toEqual({ ok: true, queueId: expect.any(Number) });
  expect(accepted.world.queue.some((p) => 'tileId' in p && p.tileId === accepted.proposal.tileId && p.type === 'house')).toBe(true);
  // The house's materials move from the hall into reserve, as for any house placed by hand.
  const paid = accepted.world.ledger.slice(entries);
  expect(paid.length).toBeGreaterThan(0);
  expect(paid.every((e) => e.source === 'store:hall' && e.destination === 'store:reserved')).toBe(true);
  expect(accepted.world.development?.proposals).toEqual([]);
  const declined = proposed();
  expect(applyCommand(declined.world, answer(declined.world, declined.proposal.id, false), citizenRules)).toEqual({ ok: true });
  expect(declined.world.queue.some((p) => 'tileId' in p && p.tileId === declined.proposal.tileId)).toBe(false);
  expect(applyCommand(declined.world, answer(declined.world, declined.proposal.id, true), citizenRules)).toEqual({ ok: false, reason: 'unknown-proposal' });
  // With the hall emptied of wood, a confirmation is refused whole and nothing is queued.
  const broke = proposed();
  const hall = broke.world.accounts['store:hall'];
  if (!hall) throw new Error('no hall store');
  hall.wood = milliunits(0);
  const outcome = applyCommand(broke.world, answer(broke.world, broke.proposal.id, true), citizenRules);
  expect(outcome).toEqual({ ok: false, reason: 'insufficient-wood' });
  expect(broke.world.queue.some((p) => 'tileId' in p && p.tileId === broke.proposal.tileId)).toBe(false);
});

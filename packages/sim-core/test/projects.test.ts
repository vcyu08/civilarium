import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, id, milliunits, tick } from '@civilarium/contracts';
import type { BuildableType, CancelProject, Command, PlaceBuilding, ProjectId, TileId, World } from '@civilarium/contracts';
import { HALL, RESERVED } from '../accounts.ts';
import { applyCommand, runUntil } from '../clock.ts';
import { stateHash } from '../hash.ts';
import { tileIdAt, tilePair } from '../hex.ts';
import { auditLedger, balance, post } from '../ledger.ts';
import { beginWork } from '../projects.ts';
import { createVillage, villageRules } from '../village.ts';

const at = (q: number, r: number): TileId => {
  const found = tileIdAt(q, r);
  if (found === null) throw new Error('ocean');
  return found;
};
const inland = at(0, 2);
const coast = at(0, 5);

/** Aurel with a path from the well to the south coast, and one to each extra cell. Path building is Task 10's. */
function village(...extra: readonly (readonly [TileId, TileId])[]): World {
  const world = createVillage('aurel');
  const south = [1, 2, 3, 4].map((r) => [at(0, r), at(0, r + 1)] as const);
  return { ...world, map: { ...world.map, paths: [...world.map.paths, ...[...south, ...extra].map(([a, b]) => tilePair(a, b))] } };
}

const revisionOf = (world: World, tileId: TileId): number => world.tileRevisions[tileId - 1] ?? -1;
const place = (world: World, recipe: BuildableType, tileId: TileId, change: Partial<PlaceBuilding> = {}): PlaceBuilding => ({
  type: 'PlaceBuilding', seq: world.lastSequence + 1, tick: world.tick, tileId, tileRevision: revisionOf(world, tileId), recipe, ...change,
});
const cancel = (world: World, queueId: ProjectId, change: Partial<CancelProject> = {}): CancelProject => {
  const project = world.queue.find((p) => p.id === queueId);
  return {
    type: 'CancelProject', seq: world.lastSequence + 1, tick: world.tick, queueId,
    tileRevision: project ? revisionOf(world, project.tileId) : 0, ...change,
  };
};
const send = (world: World, command: Command) => applyCommand(world, command, villageRules);
function placed(world: World, recipe: BuildableType, tileId: TileId): ProjectId {
  const outcome = send(world, place(world, recipe, tileId));
  if (!outcome.ok || outcome.queueId === undefined) throw new Error(`not placed: ${JSON.stringify(outcome)}`);
  return outcome.queueId;
}
const materials = (world: World, account: typeof HALL | typeof RESERVED) =>
  [balance(world, account, 'wood'), balance(world, account, 'stone')];

function expectRefused(world: World, command: Command, reason: string): void {
  const before = structuredClone(world);
  expect(send(world, command)).toEqual({ ok: false, reason });
  // Only the bookkeeping of the command itself may move.
  expect({ ...world, revision: 0, lastSequence: 0 }).toEqual({ ...before, revision: 0, lastSequence: 0 });
}

test('placing a dock reserves 16 wood and 4 stone and returns its queue ID', () => {
  const world = village();
  const queueId = placed(world, 'dock', coast);
  expect(world.queue).toEqual([{ id: queueId, type: 'dock', tileId: coast, state: 'queued' }]);
  expect(materials(world, HALL)).toEqual([64_000, 36_000]);
  expect(materials(world, RESERVED)).toEqual([16_000, 4_000]);
  expect(revisionOf(world, coast)).toBe(1);
  expect(world.buildings.some((b) => b.type === 'dock')).toBe(false);
  expect(auditLedger(world)).toEqual([]);
});

test('projects queue in the order they are placed, with distinct IDs', () => {
  const world = village();
  const ids = [placed(world, 'dock', coast), placed(world, 'farm', inland)];
  expect(world.queue.map((p) => p.id)).toEqual(ids);
  expect(new Set(ids).size).toBe(2);
});

test('an unknown recipe is refused, and so is a second hall', () => {
  for (const recipe of ['hall', 'castle', 'toString']) {
    const world = village();
    expectRefused(world, place(world, recipe as BuildableType, inland), 'unknown-recipe');
  }
});

test('an unknown tile is refused', () => {
  const world = village();
  expectRefused(world, place(world, 'farm', id<TileId>(92)), 'unknown-tile');
});

test('buildings that need research are refused until it exists', () => {
  for (const recipe of ['granary', 'market', 'school', 'workshop', 'clinic'] as const) {
    const world = village();
    expectRefused(world, place(world, recipe, inland), 'needs-technology');
  }
});

test('a command against an out-of-date tile revision is refused, whichever way it is wrong', () => {
  const world = village();
  const early = place(world, 'farm', inland, { seq: 3 });
  send(world, cancel(world, placed(world, 'house', inland)));
  // The cell is free again, but it changed twice since `early` was drawn up.
  expect(revisionOf(world, inland)).toBe(2);
  expectRefused(world, early, 'stale-tile');
  expectRefused(world, place(world, 'farm', inland, { tileRevision: 3 }), 'stale-tile');
  expect(send(world, place(world, 'farm', inland)).ok).toBe(true);
});

test('changes elsewhere do not make a tile stale', () => {
  const world = village();
  const command = place(world, 'farm', inland, { seq: 2 });
  placed(world, 'dock', coast);
  runUntil(world, [], tick(9), villageRules);
  expect(send(world, command).ok).toBe(true);
});

test('a cell with a building or a project on it is refused', () => {
  const world = village();
  expectRefused(world, place(world, 'farm', at(1, 0)), 'occupied');
  placed(world, 'farm', inland);
  expectRefused(world, place(world, 'farm', inland), 'occupied');
});

test('each building follows its GDD section 03 terrain rule', () => {
  const world = village();
  const { tiles, river } = world.map;
  const riverside = new Set(river.flat());
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const near = (t: (typeof tiles)[number], terrain: string) => t.neighbors.some((n) => n !== null && tiles[n - 1]?.terrain === terrain);
  const open = (t: (typeof tiles)[number]) => t.terrain === 'grass' || t.terrain === 'hills';
  const allowed: Readonly<Record<string, (t: (typeof tiles)[number]) => boolean>> = {
    house: (t) => t.terrain === 'hills' || (t.terrain === 'grass' && !riverside.has(t.id)),
    farm: (t) => t.terrain === 'grass',
    well: (t) => open(t) && !t.neighbors.includes(null),
    lumberCamp: (t) => open(t) && near(t, 'forest'),
    quarry: (t) => open(t) && near(t, 'rock'),
    dock: (t) => open(t) && t.neighbors.includes(null),
  };
  for (const [recipe, rule] of Object.entries(allowed)) {
    const results = new Set<boolean>();
    for (const tile of tiles.filter((t) => !taken.has(t.id))) {
      const plan = villageRules.plan(world, place(world, recipe as BuildableType, tile.id));
      expect(!plan.ok && plan.reason === 'wrong-terrain', `${recipe} on ${tile.q},${tile.r}`).toBe(!rule(tile));
      results.add(rule(tile));
    }
    expect(results.size).toBe(2);
  }
});

test('a cell needs a built path to the hall', () => {
  const world = village();
  expectRefused(world, place(world, 'farm', at(-1, 2)), 'no-path-access');
  // A path that joins two cells but not the hall does not help.
  const stray = village([at(-2, 2), at(-1, 2)]);
  expectRefused(stray, place(stray, 'farm', at(-1, 2)), 'no-path-access');
  const joined = village([at(0, 2), at(-1, 2)]);
  expect(send(joined, place(joined, 'farm', at(-1, 2))).ok).toBe(true);
});

test('a cost the hall cannot meet is refused whole', () => {
  for (const [commodity, held] of [['wood', 80_000], ['stone', 40_000]] as const) {
    const world = village();
    const short = held - (commodity === 'wood' ? 15_999 : 3_999);
    post(world, { causeId: 'test-loss', transfers: [{ source: HALL, destination: 'external:test', commodity, quantity: milliunits(short) }] });
    expectRefused(world, place(world, 'dock', coast), `insufficient-${commodity}`);
  }
});

test('reserved materials cannot be spent twice', () => {
  // Five farms and a dock use 76 of the 80 wood.
  const more = village([at(0, 2), at(-1, 2)], [at(0, 3), at(-1, 3)], [at(0, 4), at(-1, 4)]);
  for (const r of [2, 3, 4]) placed(more, 'farm', at(0, r));
  placed(more, 'dock', coast);
  placed(more, 'farm', at(-1, 2));
  placed(more, 'farm', at(-1, 3));
  expect(materials(more, HALL)).toEqual([4_000, 26_000]);
  expectRefused(more, place(more, 'farm', at(-1, 4)), 'insufficient-wood');
});

test('cancelling before work starts refunds in full', () => {
  const world = village();
  const queueId = placed(world, 'dock', coast);
  expect(send(world, cancel(world, queueId))).toEqual({ ok: true });
  expect(world.queue).toEqual([]);
  expect(materials(world, HALL)).toEqual([80_000, 40_000]);
  expect(materials(world, RESERVED)).toEqual([0, 0]);
  expect(auditLedger(world)).toEqual([]);
});

test('starting work uses the materials, and cancelling after that refunds half', () => {
  for (const [recipe, tileId, half] of [['dock', coast, [8_000, 2_000]], ['well', inland, [2_000, 3_000]]] as const) {
    const world = village();
    const queueId = placed(world, recipe, tileId);
    const [wood = 0, stone = 0] = materials(world, HALL);
    beginWork(world, queueId);
    expect(world.queue[0]?.state).toBe('active');
    expect(materials(world, RESERVED)).toEqual([0, 0]);
    expect(materials(world, HALL)).toEqual([wood, stone]);
    expect(() => { beginWork(world, queueId); }).toThrow('already started');
    expect(send(world, cancel(world, queueId))).toEqual({ ok: true });
    expect(world.queue).toEqual([]);
    expect(materials(world, HALL)).toEqual([wood + half[0], stone + half[1]]);
    expect(auditLedger(world)).toEqual([]);
  }
});

test('a cancel drawn up before work started is refused, so a full refund never turns into half', () => {
  const world = village();
  const queueId = placed(world, 'dock', coast);
  const command = cancel(world, queueId);
  beginWork(world, queueId);
  expectRefused(world, command, 'stale-tile');
});

test('an unknown or already cancelled project is refused', () => {
  const world = village();
  expectRefused(world, cancel(world, id<ProjectId>(9999)), 'unknown-project');
  const queueId = placed(world, 'dock', coast);
  send(world, cancel(world, queueId));
  expectRefused(world, cancel(world, queueId), 'unknown-project');
});

test('a resent command neither spends nor refunds again', () => {
  const world = village();
  const command = place(world, 'dock', coast);
  send(world, command);
  const hash = stateHash(world);
  expect(send(world, command)).toEqual({ ok: false, reason: 'stale-sequence' });
  expect(stateHash(world)).toBe(hash);
});

test('replaying a log of placements, refusals and cancels gives the same hash', () => {
  const live = village();
  const log: { tick: World['tick']; command: Command }[] = [];
  const run = (day: number, make: (world: World) => Command) => {
    runUntil(live, [], firstTickOfDay(gameDay(day)), villageRules);
    const entry = { tick: live.tick, command: make(live) };
    log.push(entry);
    send(live, entry.command);
  };
  run(3, (w) => place(w, 'dock', coast));
  run(3, (w) => place(w, 'dock', inland));
  run(7, (w) => place(w, 'farm', inland));
  run(9, (w) => cancel(w, w.queue[0]?.id ?? id<ProjectId>(9999)));
  const end = firstTickOfDay(gameDay(40));
  runUntil(live, [], end, villageRules);
  const replayed = village();
  expect(runUntil(replayed, log, end, villageRules).map((h) => h.outcome.ok)).toEqual([true, false, true, true]);
  expect(stateHash(replayed)).toBe(stateHash(live));
});

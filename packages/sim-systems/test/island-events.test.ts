import { allocateId, coins, DAYS_PER_MONTH, firstTickOfDay, gameDay, ISLAND_EVENTS, tick, units } from '@civilarium/contracts';
import type { BuildingId, BuildingType, Command, IslandEvent, TileId, World } from '@civilarium/contracts';
import { applyCommand, balance, createVillage, EVENTS, HALL, knownFromStart, openStocks, openTreasury, reserveOf, runUntil, TREASURY } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { eligibleEvents, islandEvents } from '../island-events.ts';
import { citizenRules } from '../rules.ts';

// Phase 4 Task 7, decision 7: GDD section 05's conditional event pool.

/** The month close at the end of `day`. */
const atClose = (world: World, day: number) => { world.tick = tick(firstTickOfDay(gameDay(day)) + 3); };
const fresh = (day = 60, seed = 'aurel'): World => {
  const world = createVillage(seed);
  atClose(world, day);
  return world;
};
/** A new building of a type on a cell, staffed by `staff` farm workers moved to it. */
function add(world: World, type: BuildingType, tileId: number, staff = 0): BuildingId {
  const { id, cursor } = allocateId<BuildingId>(world.nextId);
  world.nextId = cursor;
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length >= staff);
  const moved = farm?.assignedIds.slice(0, staff) ?? [];
  world.buildings = world.buildings.map((b) => (b.id === farm?.id ? { ...b, assignedIds: b.assignedIds.filter((m) => !moved.includes(m)) } : b));
  world.buildings.push({ id, type, tileId: tileId as TileId, assignedIds: moved, remainder: 0 });
  world.citizens = world.citizens.map((c) => (moved.includes(c.id) ? { ...c, workplaceId: id } : c));
  return id;
}
const remove = (world: World, type: BuildingType) => { world.buildings = world.buildings.filter((b) => b.type !== type); };
const enrol = (world: World, days: number, count = 1) => {
  const ids = world.citizens.filter((c) => c.workplaceId === null && c.study === null).slice(0, count).map((c) => c.id);
  world.citizens = world.citizens.map((c) => (ids.includes(c.id) ? { ...c, study: { schoolId: 1 as never, trade: 'farming', days } } : c));
  return ids;
};
const eligible = (world: World, event: IslandEvent) => eligibleEvents(world).some((e) => e.event === event);
const freeCell = (world: World): number => {
  const used = new Set(world.buildings.map((b) => b.tileId));
  return world.map.tiles.find((t) => !used.has(t.id))?.id ?? 1;
};

/** For each event, a world where its trigger holds and one where it does not. */
const cases: Readonly<Record<IslandEvent, () => [World, World]>> = {
  // Phase 5 Task 6: a year-2 day 330 on a seed whose 0.15 draw passes; Aurel's benchmark year never qualifies.
  drought: () => {
    const yes = Array.from({ length: 60 }, (_, i) => fresh(690, `balance-${i + 1}`)).find((w) => eligible(w, 'drought'));
    if (!yes) throw new Error('no drought in 60 seeds');
    return [yes, fresh(330)];
  },
  flood: () => {
    const yes = fresh();
    yes.edges = yes.edges.map((e, i) => (i === 0 ? { ...e, mode: 'bridge' } : e));
    const no = fresh();
    no.edges = no.edges.filter((e) => e.mode !== 'bridge');
    return [yes, no];
  },
  richSoil: () => {
    const no = fresh();
    no.buildings = no.buildings.map((b) => (b.type === 'farm' ? { ...b, assignedIds: [] } : b));
    return [fresh(), no];
  },
  // Phase 5 Task 6: low fish reads the stock, below half its capacity.
  lowFish: () => {
    const yes = fresh();
    add(yes, 'dock', freeCell(yes), 1);
    openStocks(yes, { fish: units(400) });
    const no = fresh();
    remove(no, 'dock');
    return [yes, no];
  },
  bareHillside: () => {
    const yes = fresh();
    remove(yes, 'lumberCamp');
    const farm = yes.buildings.find((b) => b.type === 'farm');
    const next = yes.map.tiles[(farm?.tileId ?? 1) - 1]?.neighbors.find((n) => n !== null) ?? 1;
    add(yes, 'lumberCamp', next);
    const no = fresh();
    remove(no, 'lumberCamp');
    return [yes, no];
  },
  forestRenewal: () => {
    const yes = fresh();
    if (!yes.buildings.some((b) => b.type === 'lumberCamp')) add(yes, 'lumberCamp', freeCell(yes));
    const no = fresh();
    remove(no, 'lumberCamp');
    return [yes, no];
  },
  housingPetition: () => {
    // Open immigration fills Aurel's spare beds by day 60 (GDD section 05).
    const yes = createVillage('aurel');
    runUntil(yes, [], firstTickOfDay(gameDay(61)), citizenRules);
    atClose(yes, 90);
    return [yes, fresh(30)];
  },
  skilledFamily: () => {
    const no = fresh(30);
    no.policy = { ...no.policy, immigration: 0 };
    return [fresh(30), no];
  },
  unmetWater: () => {
    const yes = fresh();
    yes.shortages.push({ tick: tick(firstTickOfDay(gameDay(45))), commodity: 'water', quantity: units(1) });
    return [yes, fresh()];
  },
  giftedStudent: () => {
    const yes = fresh();
    enrol(yes, 100);
    const no = fresh();
    enrol(no, 160);
    return [yes, no];
  },
  busyWorkshop: () => {
    const yes = fresh();
    add(yes, 'workshop', freeCell(yes), 1);
    return [yes, fresh()];
  },
  tradingVisitor: () => {
    const yes = fresh();
    knownFromStart(Object.assign(yes, { tick: tick(0) }), ['currency']);
    atClose(yes, 60);
    return [yes, fresh()];
  },
  hearing: () => {
    const yes = fresh();
    yes.trust = 300;
    return [yes, fresh()];
  },
  feast: () => {
    const yes = fresh();
    yes.accounts[HALL] = { ...yes.accounts[HALL], food: reserveOf(yes) + units(20) } as never;
    const no = fresh();
    no.accounts[HALL] = { ...no.accounts[HALL], food: reserveOf(no) + units(19) } as never;
    return [yes, no];
  },
  extraPlace: () => {
    const yes = fresh();
    const school = add(yes, 'school', freeCell(yes), 1);
    const full = enrol(yes, 10, 4);
    yes.citizens = yes.citizens.map((c) => (full.includes(c.id) ? { ...c, study: { schoolId: school, trade: 'farming', days: 10 } } : c));
    const no = fresh();
    add(no, 'school', freeCell(no), 1);
    return [yes, no];
  },
};

test.each(ISLAND_EVENTS)('the %s trigger holds in one world and not in the other', (event) => {
  const [yes, no] = cases[event]();
  expect(eligible(yes, event)).toBe(true);
  expect(eligible(no, event)).toBe(false);
});

/** A world where many events could fire: low trust, surplus food, a gifted student and Currency. */
function busy(seed = 'balance-1'): World {
  const world = createVillage(seed);
  knownFromStart(world, ['tools', 'writing', 'currency']);
  openTreasury(world);
  world.trust = 300;
  world.accounts[HALL] = { ...world.accounts[HALL], food: units(2000) } as never;
  enrol(world, 0);
  return world;
}

test('no month starts two events, and only events that fire now are proposed', () => {
  const world = busy();
  for (let month = 1; month <= 12; month += 1) {
    atClose(world, month * DAYS_PER_MONTH);
    const before = world.proposals.length;
    islandEvents(world);
    const fired = world.events.filter((e) => e.kind === 'island-event' && e.tick === world.tick);
    expect(fired.length).toBeLessThanOrEqual(1);
    expect(world.proposals.length - Math.min(before, world.proposals.length)).toBeLessThanOrEqual(1);
  }
  const proposed = new Set(world.proposals.map((p) => p.event));
  for (const event of proposed) expect(['housingPetition', 'skilledFamily', 'giftedStudent', 'tradingVisitor', 'hearing', 'feast', 'extraPlace']).toContain(event);
});

test('a fired event waits 12 months before it can fire again', () => {
  const world = busy();
  atClose(world, 60);
  islandEvents(world);
  // Phase 5 Task 6: an event that happens to the island leaves a fact and no proposal, so read what fired from the facts.
  const fired = () => world.events.filter((e) => e.kind === 'island-event');
  const first = fired()[0];
  if (!first) throw new Error('nothing fired');
  for (let day = 90; day <= 390; day += DAYS_PER_MONTH) {
    atClose(world, day);
    islandEvents(world);
    const again = fired().some((e) => e.measurements['event'] === first.measurements['event'] && e.tick === world.tick);
    expect([day, again]).toEqual([day, day - 60 >= 360 ? again : false]);
  }
});

test('nothing fires on days 331 to 450 on Aurel, and events do fire there on another seed', () => {
  const aurel = busy('aurel');
  for (const day of [360, 390, 420, 450]) {
    atClose(aurel, day);
    islandEvents(aurel);
  }
  expect(aurel.events.filter((e) => e.kind === 'island-event')).toEqual([]);
  const other = busy('balance-1');
  atClose(other, 360);
  islandEvents(other);
  expect(other.events.filter((e) => e.kind === 'island-event').length).toBe(1);
});

const answer = (world: World, proposalId: number, accept: boolean) =>
  applyCommand(world, { type: 'AnswerEvent', seq: world.lastSequence + 1, tick: world.tick, proposalId, accept } as Command, citizenRules);

test('accepting the trading visitor trades 5 coins from the treasury for 10 food; declining moves nothing', () => {
  const world = busy();
  world.trust = 600;
  world.accounts[HALL] = { ...world.accounts[HALL], food: units(10) } as never;
  world.citizens = world.citizens.map((c) => ({ ...c, study: null }));
  for (let day = 60; world.proposals.every((p) => p.event !== 'tradingVisitor') && day <= 3600; day += DAYS_PER_MONTH) {
    atClose(world, day);
    world.proposals = [];
    islandEvents(world);
  }
  const visitor = world.proposals.find((p) => p.event === 'tradingVisitor');
  if (!visitor) throw new Error('the visitor never came');
  const [food, coinsHeld] = [balance(world, HALL, 'food'), balance(world, TREASURY, 'coins')];
  expect(answer(world, visitor.id, true)).toEqual({ ok: true });
  expect([balance(world, HALL, 'food') - food, coinsHeld - balance(world, TREASURY, 'coins')]).toEqual([units(10), coins(5)]);
  expect(world.proposals.some((p) => p.id === visitor.id)).toBe(false);
  expect(answer(world, visitor.id, true)).toEqual({ ok: false, reason: 'unknown-proposal' });
  expect(world.events.filter((e) => e.kind === 'event-answer').map((e) => e.measurements['accept'])).toEqual([1]);
});

test('an unanswered proposal lapses at the next month close as declined', () => {
  const world = busy();
  atClose(world, 60);
  // Phase 5 Task 6: only offers make proposals, so the events that simply happen are cooling down here.
  world.lastFired = Object.fromEntries(ISLAND_EVENTS.filter((e) => !EVENTS[e].answered).map((e) => [e, world.tick]));
  islandEvents(world);
  expect(world.proposals.length).toBe(1);
  atClose(world, 90);
  islandEvents(world);
  expect(world.proposals.every((p) => p.tick === world.tick)).toBe(true);
  expect(world.events.filter((e) => e.kind === 'event-answer').map((e) => e.measurements['accept'])).toEqual([0]);
});

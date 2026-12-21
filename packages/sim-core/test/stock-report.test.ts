import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, id, units } from '@civilarium/contracts';
import type { EdgeId } from '@civilarium/contracts';
import { HALL } from '../accounts.ts';
import { runUntil } from '../clock.ts';
import { closeEdge } from '../edges.ts';
import { balance } from '../ledger.ts';
import { stockReport } from '../stock-report.ts';
import { createVillage, villageRules } from '../village.ts';
import { at } from './building.ts';

const toDay = (world: ReturnType<typeof createVillage>, day: number) => { runUntil(world, [], firstTickOfDay(gameDay(day)), villageRules); };

test('before the first day closes there are stores but no day to report', () => {
  const report = stockReport(createVillage('aurel'), 'food');
  expect(report).toMatchObject({ stored: units(500), capacity: units(1200), dailyNeed: units(20), daysStored: 25, lastDay: null, outlook: { kind: 'unknown' } });
});

test('the last day adds up, entry by entry, to the change in stores', () => {
  const world = createVillage('aurel');
  toDay(world, 5);
  const before = balance(world, HALL, 'food');
  toDay(world, 6);
  const { stored, lastDay, outlook } = stockReport(world, 'food');
  if (!lastDay) throw new Error('no day');
  expect(lastDay.day).toBe(5);
  expect(lastDay.made.map((m) => [m.type, m.quantity])).toEqual([['farm', units(24)]]);
  expect(lastDay.used).toBe(units(20));
  expect(stored - before).toBe(units(24) - lastDay.used - lastDay.wasted);
  expect(outlook).toEqual({ kind: 'growing' });
});

test('in the dry season it says when stores run out, and that the harvest was cut', () => {
  const world = createVillage('aurel');
  toDay(world, 363);
  const { stored, lastDay, outlook } = stockReport(world, 'food');
  expect(lastDay?.made[0]).toMatchObject({ quantity: units(14.4), dry: true });
  expect(outlook).toEqual({ kind: 'emptying', days: Math.floor(stored / units(9.6)) });
});

test('once stores are empty it counts unmet need', () => {
  const world = createVillage('aurel');
  toDay(world, 451);
  const report = stockReport(world, 'food');
  expect(report.stored).toBe(0);
  expect(report.outlook).toEqual({ kind: 'empty' });
  expect(report.lastDay?.unmet).toBe(units(9.6));
  expect(report.totalUnmet).toBe(world.shortages.filter((s) => s.commodity === 'food').reduce((sum, s) => sum + s.quantity, 0));
});

test('food that cannot reach the hall is shown as waiting and does not count as stored', () => {
  const world = createVillage('aurel');
  const [farmPath] = world.edges;
  if (!farmPath) throw new Error('no paths');
  // With a second route to a house the farm still works, so cut the hall off instead: every path at the hall closes.
  world.edges.push({ ...farmPath, id: id<EdgeId>(9000), endpoints: [at(1, -1), at(1, 0)] });
  // Workers walk from their own homes (M05), so the farmers live in that house.
  const house = world.buildings.find((b) => b.type === 'house' && b.tileId === at(1, -1));
  const farmers = world.buildings.find((b) => b.type === 'farm')?.assignedIds ?? [];
  if (!house) throw new Error('no house beside the farm');
  world.citizens = world.citizens.map((c) => (farmers.includes(c.id) ? { ...c, homeId: house.id } : c));
  for (const edge of world.edges.filter((e) => e.endpoints.includes(at(0, 0)))) closeEdge(world, edge.id, firstTickOfDay(gameDay(50)));
  toDay(world, 2);
  const report = stockReport(world, 'food');
  expect(report.waiting).toBe(units(24));
  expect(report.stored).toBe(units(480));
  expect(report.outlook).toEqual({ kind: 'emptying', days: 24 });
});

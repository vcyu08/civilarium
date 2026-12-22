import { expect, test } from 'vitest';
import type { Comparison } from '@civilarium/runtime/messages';
import { changeText, chartPoints, deltaRows } from '../comparison-words.ts';

// Phase 6 Task 5: the delta table, changed settings and chart lines, worded and drawn from the worker's comparison.

const point = (day: number, food: number, timber: number, population: number) => ({ day, food, water: 1000, timber, population, knowledge: 4500 });
const comparison = {
  jobId: 1, fromDay: 331, day: 450,
  a: { place: { branchId: 'main', slot: 0 }, series: [point(331, 1000, 400_000, 20), point(450, 912, 380_500, 18)] },
  b: { place: { branchId: 'b2', slot: 1 }, series: [point(331, 1000, 400_000, 20), point(450, 1000, 371_000, 21)] },
  delta: { food: 88, water: 0, timber: -9_500, population: 3, knowledge: 0 },
  changed: [{ branchId: 'b2', tick: 1320, command: { type: 'PlaceBuilding', seq: 5, tick: 1320, recipe: 'dock', tileId: 9, tileRevision: 0 } }],
} as unknown as Comparison;

test('the delta table reads A, B and the change at the aligned day', () => {
  expect(deltaRows(comparison)).toEqual([
    { measure: 'Food coverage', a: '91.2%', b: '100%', change: '+8.8 points' },
    { measure: 'Water coverage', a: '100%', b: '100%', change: 'no change' },
    { measure: 'Timber', a: '380.5', b: '371', change: '−9.5' },
    { measure: 'Population', a: '18', b: '21', change: '+3' },
    { measure: 'Knowledge', a: '4.5', b: '4.5', change: 'no change' },
  ]);
});

test('changed settings name the branch, the day and what was done', () => {
  const [entry] = comparison.changed;
  if (!entry) throw new Error('no change');
  expect(changeText(entry, (id) => (id === 'b2' ? 'Branch 2' : 'First line'))).toBe('Branch 2, Day 331: ordered a dock');
});

test('a chart line spans the box, both branches on one scale', () => {
  const lines = chartPoints(comparison, 'population', 100, 50);
  // Population runs from 18 to 21 across both: 20 is two thirds up, 18 at the bottom, 21 at the top.
  expect(lines.a).toBe('0,16.67 100,50');
  expect(lines.b).toBe('0,16.67 100,0');
});

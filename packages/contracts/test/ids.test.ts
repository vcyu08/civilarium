import { expect, test } from 'vitest';
import { allocateId, FIRST_ID, id } from '../index.ts';
import type { BuildingId, EdgeId, IdCursor } from '../index.ts';

test('allocation is sequential and never repeats, across kinds', () => {
  let cursor = FIRST_ID;
  const seen: number[] = [];
  for (let i = 0; i < 1000; i += 1) {
    const next = i % 2 === 0 ? allocateId<BuildingId>(cursor) : allocateId<EdgeId>(cursor);
    seen.push(next.id);
    cursor = next.cursor;
  }
  expect(seen).toEqual(Array.from({ length: 1000 }, (_, i) => i + 1));
});

test('a cursor restored from a save continues without reuse', () => {
  const first = allocateId<BuildingId>(FIRST_ID);
  const restored = id<IdCursor>(JSON.parse(JSON.stringify(first.cursor)));
  expect(allocateId<BuildingId>(restored).id).toBe(first.id + 1);
});

test.each([0, -1, 1.5, NaN, Infinity, 2 ** 53, '7', null, undefined])('id rejects %s', (bad) => {
  expect(() => id<BuildingId>(bad)).toThrow(RangeError);
});

test('allocation stops rather than leaving the safe integer range', () => {
  expect(() => allocateId<BuildingId>(id<IdCursor>(Number.MAX_SAFE_INTEGER))).toThrow(RangeError);
});

test('IDs of different kinds cannot be swapped', () => {
  const building = id<BuildingId>(1);
  // @ts-expect-error a building ID is not an edge ID
  const edge: EdgeId = building;
  expect(edge).toBe(1);
});

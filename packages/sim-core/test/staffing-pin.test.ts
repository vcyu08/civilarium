import { expect, test } from 'vitest';
import { createVillage, pinShifts, shifts, shiftsAt } from '../index.ts';

// Phase 5 Task 10: pinning the shifts changes only how often they are worked out, never what they are.

test('pinned shifts equal unpinned ones, and a pin for one world does not apply to another', () => {
  const world = createVillage('aurel');
  const second = (w: typeof world) => {
    const b = w.buildings[1];
    if (!b) throw new Error('needs two buildings');
    return b;
  };
  const plain = shifts(world);
  const fewer = { ...world, buildings: world.buildings.map((b, i) => (i === 1 ? { ...b, assignedIds: b.assignedIds.slice(1) } : b)) };
  const seen = pinShifts(world, () => ({
    same: shifts(world),
    other: shiftsAt(fewer, second(fewer)).length,
    nested: pinShifts(fewer, () => shiftsAt(fewer, second(fewer)).length),
    after: shifts(world),
  }));
  expect(seen.same).toEqual(plain);
  expect(seen.other).toBe(shiftsAt(fewer, second(fewer)).length);
  expect(seen.nested).toBe(seen.other);
  // The outer pin is back after the nested one.
  expect(seen.after).toBe(seen.same);
  // Outside any pin, shifts are worked out afresh again.
  expect(shifts(world)).not.toBe(seen.same);
});

test('a pin ends even when the read throws', () => {
  const world = createVillage('aurel');
  expect(() => pinShifts(world, () => { throw new Error('read failed'); })).toThrow('read failed');
  expect(shifts(world)).not.toBe(shifts(world));
});

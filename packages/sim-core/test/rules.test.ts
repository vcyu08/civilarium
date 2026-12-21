import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { runUntil } from '../clock.ts';
import { stateHash } from '../hash.ts';
import { describeRules, rulesHash } from '../rules.ts';
import { createVillage, villageRules } from '../village.ts';
import { coast, place, village } from './building.ts';

test('every world carries the hash of the rules it runs on', () => {
  expect(createVillage('aurel').rulesHash).toBe(rulesHash);
  expect(rulesHash).toMatch(/^[0-9a-f]{64}$/);
});

test('changing any balance number changes the hash, fractions included', () => {
  const hash = (exponent: number) => stateHash(describeRules({ farm: { exponent, jobs: 4 }, names: ['a'] }));
  expect(hash(0.55)).toBe(hash(0.55));
  expect(hash(0.55)).not.toBe(hash(0.56));
});

/**
 * If this fails, the engine now plays an old save differently. When that is intended, raise RULES_VERSION in rules.ts
 * so old saves are refused, then update both values.
 */
test('the same commands still give the same island under this rules version', () => {
  const world = village();
  runUntil(world, [{ tick: tick(6), command: place(world, 'dock', coast) }], firstTickOfDay(gameDay(451)), villageRules);
  // Schema version 2 only added stores that stay empty here, so without them the state is the Phase 1 one, byte for byte.
  const { citizens, households, ...rest } = world;
  const phase1 = { ...rest, schemaVersion: '1', buildings: world.buildings.map((b) => {
    const copy: Partial<typeof b> = { ...b };
    delete copy.assignedIds;
    return copy;
  }) };
  expect([citizens, households, world.buildings.flatMap((b) => b.assignedIds)]).toEqual([[], [], []]);
  expect([rulesHash, stateHash(phase1)]).toEqual([
    '562cb207e4a1fd989f1c59dc78f3027f9f2da64bc78877f4e312789498b0ef96',
    'e1c36ea0e87037c2b827dc4752195caf5be0026144eafc81a24224f7ce746ff4',
  ]);
  expect(stateHash(world)).toBe('c79690a3d5bd54a07cef853c749964a02792ca2c7bbf106a1e49d30073d37610');
});

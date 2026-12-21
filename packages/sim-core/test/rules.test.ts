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
  expect([rulesHash, stateHash(world)]).toEqual([
    '15561f9bad1dd5ae8d9cd052ed0632532e124609a2db0df962ed4af9fa161703',
    '0cdb1a0fa71cd86fb5d4afa809d9da2eb52b20af20ce6a5c2261bba7452c4f9a',
  ]);
});

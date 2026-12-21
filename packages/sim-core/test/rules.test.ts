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
    '1bf6868df70a1df2e0a92b6b33b59648de9d0dc3b122ebe79b8b4bd45253bd07',
    '1cd17c925e91c26f180e11584557a2d7554e689d134ce9d5667a0b64d6364035',
  ]);
});

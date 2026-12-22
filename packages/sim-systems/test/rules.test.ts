import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { BuildableType, TileId, World } from '@civilarium/contracts';
import { addEdge, createVillage, rulesHash, runUntil, stateHash, tileIdAt, tilePair } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { citizenRules } from '../rules.ts';

const place = (world: World, recipe: BuildableType, tileId: TileId) => ({
  type: 'PlaceBuilding' as const, seq: 1, tick: tick(6), tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0, recipe,
});

/**
 * The game's own rules, illness included. If this fails, the game now plays an old save differently. When that is
 * intended, raise RULES_VERSION in sim-core's rules.ts so old saves are refused, then update both values.
 */
test('the same commands still give the same island under the game rules of this version', () => {
  const at = (q: number, r: number): TileId => {
    const found = tileIdAt(q, r);
    if (found === null) throw new Error('ocean');
    return found;
  };
  // The sim-core rules test's island: a path from the well to the south coast, and a dock there on day 2.
  const world = createVillage('aurel');
  for (const r of [1, 2, 3, 4]) addEdge(world, tilePair(at(0, r), at(0, r + 1)));
  const coast = at(0, 5);
  runUntil(world, [{ tick: tick(6), command: place(world, 'dock', coast) }], firstTickOfDay(gameDay(451)), citizenRules);
  expect([rulesHash, stateHash(world)]).toEqual([
    '0bcb335b858144ce707ca7a3b15843404f173aa967efa74cae1d8b9e67e176cb',
    '6d7ffae885c8cb4fe01eecc5020ce2e546fcd69d35f2dea7c31ee73e463a5ea2',
  ]);
});

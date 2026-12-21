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
    '438f5bff0d1bb1c42cb45a4359e87c89225745c1f894ce509338ee0da13decfc',
    '83640da0430a8103013803b677ef9057d679cb5f7c8f1b4627b6bd3ae6f57c5f',
  ]);
});

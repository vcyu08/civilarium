import { id, tick } from '@civilarium/contracts';
import type { IdCursor, World } from '@civilarium/contracts';
import { createIsland } from './island.ts';

/** A world at tick 0 with its island but no stores. The starting stock arrives in Task 6. */
export function createWorld(seed: string): World {
  const map = createIsland(seed);
  return {
    schemaVersion: '1',
    seed,
    map,
    tick: tick(0),
    // Tiles took the first IDs.
    nextId: id<IdCursor>(map.tiles.length + 1),
    revision: 0,
    lastSequence: 0,
    accounts: {},
    ledger: [],
  };
}

import { id, tick } from '@civilarium/contracts';
import type { IdCursor, World } from '@civilarium/contracts';
import { createIsland } from './island.ts';
import { rulesHash } from './rules.ts';

/** A world at tick 0 with its island but no stores, buildings or people. createVillage adds those. */
export function createWorld(seed: string): World {
  const map = createIsland(seed);
  return {
    schemaVersion: '1',
    rulesHash,
    seed,
    map,
    tick: tick(0),
    // Tiles took the first IDs.
    nextId: id<IdCursor>(map.tiles.length + 1),
    revision: 0,
    lastSequence: 0,
    accounts: {},
    ledger: [],
    buildings: [],
    queue: [],
    tileRevisions: map.tiles.map(() => 0),
    edgeRevisions: {},
    edges: [],
    topologyVersion: 0,
    residents: { adults: 0, children: 0 },
    crew: 0,
    shortages: [],
  };
}

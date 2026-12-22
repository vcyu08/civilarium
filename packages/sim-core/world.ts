import { MARKET, POLICY_DEFAULTS, TRUST } from '@civilarium/content';
import { id, tick } from '@civilarium/contracts';
import type { IdCursor, World } from '@civilarium/contracts';
import { createIsland } from './island.ts';
import { rulesHash } from './rules.ts';

/** A world at tick 0 with its island but no stores, buildings or people. createVillage adds those. */
export function createWorld(seed: string, rules: string = rulesHash): World {
  const map = createIsland(seed);
  return {
    // Version 2 added citizens and households (Phase 2).
    schemaVersion: '3',
    branchId: 'main',
    rulesHash: rules,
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
    citizens: [],
    events: [],
    research: null,
    discoveries: [],
    policy: { ...POLICY_DEFAULTS },
    pendingPolicy: {},
    foodPrice: MARKET.startingPrice,
    payroll: { receipts: 0, labor: 0, median: 0 },
    trust: TRUST.start,
    lowTrustMonths: 0,
    proposals: [],
    lastFired: {},
    extraPlaces: [],
    victory: {
      streaks: { prosperity: 0, stewardship: 0, learning: 0 },
      resets: { prosperity: null, stewardship: null, learning: null },
      won: null,
    },
    harvestShortfalls: [],
    effects: [],
    households: [],
    shortages: [],
  };
}

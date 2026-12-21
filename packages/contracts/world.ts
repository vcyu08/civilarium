import type { BuildingId, CitizenId, EdgeId, IdCursor, ProjectId, TileId } from './ids.ts';
import type { Good, LedgerEntry, StoreAccount } from './ledger.ts';
import type { IslandMap, StartFacility, TilePair } from './map.ts';
import type { Citizen, Household } from './people.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Balances = Record<Good, Milliunits> & { coins: Centicoins };

/** The facilities of GDD section 03. Content holds their rules. */
export type BuildingType = StartFacility | 'quarry' | 'dock' | 'granary' | 'market' | 'school' | 'workshop' | 'clinic';
/** The hall is only ever a starting building. */
export type BuildableType = Exclude<BuildingType, 'hall'>;

export type EdgeMode = 'path' | 'bridge';

/** A built edge (TDD section 02). PHASE-3: goods capacity and occupied slots join it with the market. */
export interface Edge {
  readonly id: EdgeId;
  readonly endpoints: TilePair;
  readonly mode: EdgeMode;
  readonly costMinutes: number;
  /** Closed while this is set. It clears at the first dawn at or after this tick. */
  readonly disabledUntil: Tick | null;
}

/** One entry in the construction queue. A queued one has its materials reserved; an active one has used them. */
interface Work {
  readonly id: ProjectId;
  readonly state: 'queued' | 'active';
  /** Work left, in days of one crew member. */
  readonly crewDays: number;
}

export interface BuildingProject extends Work {
  readonly type: BuildableType;
  readonly tileId: TileId;
}

export interface EdgeProject extends Work {
  readonly type: EdgeMode;
  readonly edge: TilePair;
}

export type Project = BuildingProject | EdgeProject;

export interface Building {
  readonly id: BuildingId;
  readonly type: BuildingType;
  readonly tileId: TileId;
  /** PHASE-2: a count until citizens hold jobs. Phase 2 Task 2 replaces it with assignedIds. */
  readonly workers: number;
  /** The citizens who work here, sorted. */
  readonly assignedIds: readonly CitizenId[];
  /** The accumulator of TDD section 03: output too small to post yet, in billionths of a milliunit. */
  readonly remainder: number;
}

/** PHASE-2: residents are only a count until citizens and households arrive. */
export interface Residents {
  readonly adults: number;
  readonly children: number;
}

/** Need that stores could not meet, kept apart from the ledger because nothing moved (TDD section 03). */
export interface Shortage {
  readonly tick: Tick;
  readonly commodity: Good;
  readonly quantity: Milliunits;
}

/**
 * The authoritative state (TDD section 02). Only sim-core changes it, and only through the clock and ledger.
 * PHASE-6: branchId joins it with branches.
 */
export interface World {
  readonly schemaVersion: string;
  /** The engine and balance tables this world runs on. */
  readonly rulesHash: string;
  readonly seed: string;
  readonly map: IslandMap;
  /** The next tick to run. Between ticks the world sits on this tick's boundary. */
  tick: Tick;
  nextId: IdCursor;
  /** Rises with every tick and every accepted or refused command, so a client can detect a missed change. */
  revision: number;
  /** The highest command sequence handled, so a resent command is recognized. */
  lastSequence: number;
  accounts: Record<StoreAccount, Balances>;
  ledger: LedgerEntry[];
  /** Sorted by ID. */
  buildings: Building[];
  /** Construction projects in the order the crew takes them. */
  queue: Project[];
  /**
   * TDD section 02's Tile.revision, by tile ID minus one. It is kept here because `map` is the island as generated
   * and never changes. It rises whenever what stands or is planned on the cell changes.
   */
  tileRevisions: number[];
  /** The same for edges, by "lower-higher" tile IDs. An edge nothing has touched is missing and counts as 0. */
  edgeRevisions: Record<string, number>;
  /** Built paths and bridges, sorted by ID. `map.paths` is only where they started. */
  edges: Edge[];
  /** Rises whenever an edge is added, closed or reopened (TDD section 02). */
  topologyVersion: number;
  residents: Residents;
  /** Sorted by ID, the dead and departed included. */
  citizens: Citizen[];
  /** Sorted by ID. */
  households: Household[];
  /** PHASE-2: how many adults work on construction, as a count until citizens hold jobs. */
  crew: number;
  shortages: Shortage[];
}

/** A world for reading only. Planning a command gets this, so it cannot change anything. */
export type WorldView = Readonly<Omit<World, 'accounts' | 'ledger' | 'buildings' | 'queue' | 'tileRevisions' | 'edgeRevisions' | 'edges' | 'shortages' | 'citizens' | 'households'>> & {
  readonly accounts: Readonly<Record<StoreAccount, Readonly<Balances>>>;
  readonly ledger: readonly LedgerEntry[];
  readonly buildings: readonly Building[];
  readonly queue: readonly Project[];
  readonly tileRevisions: readonly number[];
  readonly edgeRevisions: Readonly<Record<string, number>>;
  readonly edges: readonly Edge[];
  readonly shortages: readonly Shortage[];
  readonly citizens: readonly Citizen[];
  readonly households: readonly Household[];
};

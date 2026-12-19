import type { BuildingId, IdCursor, ProjectId, TileId } from './ids.ts';
import type { Good, LedgerEntry, StoreAccount } from './ledger.ts';
import type { IslandMap, StartFacility } from './map.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Balances = Record<Good, Milliunits> & { coins: Centicoins };

/** The facilities of GDD section 03. Content holds their rules. */
export type BuildingType = StartFacility | 'quarry' | 'dock' | 'granary' | 'market' | 'school' | 'workshop' | 'clinic';
/** The hall is only ever a starting building. */
export type BuildableType = Exclude<BuildingType, 'hall'>;

/** A building in the construction queue. A queued one has its materials reserved; an active one has used them. */
export interface Project {
  readonly id: ProjectId;
  readonly type: BuildableType;
  readonly tileId: TileId;
  readonly state: 'queued' | 'active';
  /** Work left, in days of one crew member. */
  readonly crewDays: number;
}

export interface Building {
  readonly id: BuildingId;
  readonly type: BuildingType;
  readonly tileId: TileId;
  /** PHASE-2: a count until citizens hold jobs. */
  readonly workers: number;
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
 * rulesHash joins it with saves in Task 12. PHASE-6: branchId joins it with branches.
 */
export interface World {
  readonly schemaVersion: string;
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
  residents: Residents;
  /** PHASE-2: how many adults work on construction, as a count until citizens hold jobs. */
  crew: number;
  shortages: Shortage[];
}

/** A world for reading only. Planning a command gets this, so it cannot change anything. */
export type WorldView = Readonly<Omit<World, 'accounts' | 'ledger' | 'buildings' | 'queue' | 'tileRevisions' | 'shortages'>> & {
  readonly accounts: Readonly<Record<StoreAccount, Readonly<Balances>>>;
  readonly ledger: readonly LedgerEntry[];
  readonly buildings: readonly Building[];
  readonly queue: readonly Project[];
  readonly tileRevisions: readonly number[];
  readonly shortages: readonly Shortage[];
};

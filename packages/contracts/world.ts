import type { BuildingId, IdCursor, TileId } from './ids.ts';
import type { Good, LedgerEntry, StoreAccount } from './ledger.ts';
import type { IslandMap, StartFacility } from './map.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Balances = Record<Good, Milliunits> & { coins: Centicoins };

/** Facilities in Phase 1. Content holds their rules. */
export type BuildingType = StartFacility | 'dock';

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
  residents: Residents;
  shortages: Shortage[];
}

/** A world for reading only. Planning a command gets this, so it cannot change anything. */
export type WorldView = Readonly<Omit<World, 'accounts' | 'ledger' | 'buildings' | 'shortages'>> & {
  readonly accounts: Readonly<Record<StoreAccount, Readonly<Balances>>>;
  readonly ledger: readonly LedgerEntry[];
  readonly buildings: readonly Building[];
  readonly shortages: readonly Shortage[];
};

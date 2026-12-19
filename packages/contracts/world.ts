import type { IdCursor } from './ids.ts';
import type { Good, LedgerEntry, StoreAccount } from './ledger.ts';
import type { IslandMap } from './map.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Balances = Record<Good, Milliunits> & { coins: Centicoins };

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
}

/** A world for reading only. Planning a command gets this, so it cannot change anything. */
export type WorldView = Readonly<Omit<World, 'accounts' | 'ledger'>> & {
  readonly accounts: Readonly<Record<StoreAccount, Readonly<Balances>>>;
  readonly ledger: readonly LedgerEntry[];
};

import type { TransactionId } from './ids.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Good = 'food' | 'water' | 'wood' | 'stone';
export type Commodity = Good | 'coins';

/** An account whose balance is tracked and may never go negative. */
export type StoreAccount = `store:${string}`;
/** A named source or sink outside the island's stores. Every creation and loss goes through one (TDD section 03). */
export type ExternalAccount = `external:${string}`;
export type Account = StoreAccount | ExternalAccount;

interface Route {
  readonly source: Account;
  readonly destination: Account;
}

export type Transfer =
  | (Route & { readonly commodity: Good; readonly quantity: Milliunits })
  | (Route & { readonly commodity: 'coins'; readonly quantity: Centicoins });

/** TDD section 02. The recipe is recorded only when one caused the entry. */
export type LedgerEntry = Transfer & {
  readonly tick: Tick;
  readonly transactionId: TransactionId;
  readonly causeId: string;
  readonly recipeId?: string;
};

/** Transfers that happen together or not at all. */
export interface Transaction {
  readonly causeId: string;
  readonly recipeId?: string;
  readonly transfers: readonly Transfer[];
}

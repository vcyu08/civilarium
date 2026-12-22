import type { World } from '@civilarium/contracts';
import { IndexedDbShelf } from './indexed-db.ts';
import { SaveFile } from './saves.ts';
import type { Shelf } from './shelf.ts';

// Phase 9 Task 2 (decision 1): an earlier settlement of a campaign is read, never played, from its own ordinary saves.

export type SettlementRead = { readonly ok: true; readonly world: World } | { readonly ok: false; readonly problem: string };

/** The world of the save the settlement's game would open, checked as a load checks it. Nothing is written. */
export async function settlementWorld(shelf: Shelf): Promise<SettlementRead> {
  try {
    const { save } = await new SaveFile(shelf).load();
    return { ok: true, world: save.snapshot };
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) };
  }
}

/** The same, from the database where the settlement's saves are kept. */
export const readSettlement = (database: string): Promise<SettlementRead> => settlementWorld(new IndexedDbShelf(database));

import { safeInteger } from './integer.ts';

declare const kind: unique symbol;

export type Id<Kind extends string> = number & { readonly [kind]: Kind };
export type TileId = Id<'tile'>;
export type BuildingId = Id<'building'>;
/** The "queue ID" of TDD section 01. */
export type ProjectId = Id<'project'>;
export type EdgeId = Id<'edge'>;
export type TransactionId = Id<'transaction'>;
export type CitizenId = Id<'citizen'>;
export type HouseholdId = Id<'household'>;

/** The World record's `nextId` (TDD section 02). It only moves forward, so no ID recycles within a branch. */
export type IdCursor = Id<'cursor'>;

/** Checks an ID arriving from a save or a message. */
export const id = <T extends Id<string>>(value: unknown): T => safeInteger(value, 'id', 1) as T;

export const FIRST_ID = id<IdCursor>(1);

/** Hands out the next ID and the cursor to store in its place. All kinds share one cursor. */
export function allocateId<T extends Id<string>>(cursor: IdCursor): { readonly id: T; readonly cursor: IdCursor } {
  return { id: id<T>(cursor), cursor: id<IdCursor>(cursor + 1) };
}

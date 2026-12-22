import type { World } from '@civilarium/contracts';
import { stateHash } from '@civilarium/sim-core';
import { MAIN } from './shelf.ts';
import type { Save } from './shelf.ts';

// Phase 6 Task 7 (decision 5, TDD section 02): "verify hash before migration, migrate one version at a time on a
// copy and validate again. Preserve unknown future versions untouched." A stored save is never rewritten here.

export const SCHEMA_VERSION = 3;

type Snapshot = Readonly<Record<string, unknown>>;

/** One step per schema version: STEPS[n] turns a version-n snapshot into version n + 1. */
const STEPS: Readonly<Record<number, (snapshot: Snapshot) => Snapshot>> = {
  // Phase 6 Task 1: every world before branches was the first line.
  2: (snapshot) => ({ ...snapshot, schemaVersion: '3', branchId: MAIN }),
};

export type Migrated = { readonly ok: true; readonly save: Save } | { readonly ok: false; readonly problem: string };

/**
 * The save as this version reads it: itself when current, otherwise a migrated copy with its checksum taken again.
 * The caller validates the result as it would any current save.
 */
export function migrated(save: Save): Migrated {
  const version = Number(save.snapshot.schemaVersion);
  if (!Number.isSafeInteger(version) || version > SCHEMA_VERSION) return { ok: false, problem: 'this save was made by a newer version of the game' };
  if (version === SCHEMA_VERSION) return { ok: true, save };
  for (let v = version; v < SCHEMA_VERSION; v += 1) {
    if (!STEPS[v]) return { ok: false, problem: 'this save was made by an earlier version of the game, which this one cannot open' };
  }
  // Only bytes whose hash holds are worth migrating.
  if (save.snapshot.tick !== save.tick || stateHash(save.snapshot) !== save.checksum) return { ok: false, problem: 'this save is damaged' };
  let snapshot: Snapshot = structuredClone(save.snapshot) as unknown as Snapshot;
  for (let v = version; v < SCHEMA_VERSION; v += 1) {
    const step = STEPS[v];
    if (!step) break;
    snapshot = step(snapshot);
  }
  const world = snapshot as unknown as World;
  return { ok: true, save: { ...save, snapshot: world, checksum: stateHash(world) } };
}

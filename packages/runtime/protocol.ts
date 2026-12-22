import type { Branch, Command, CommandRefusal, Founding, LedgerEntry, ProjectId, Shortage, Tick, World } from '@civilarium/contracts';
import type { Speed } from './pacer.ts';
import type { Comparison, Place } from './compare.ts';
import type { SaveEntry } from './shelf.ts';

/** On every packet (TDD section 10). From the UI, `revision` is the last one it saw; from the worker, the current one. */
interface Packet {
  readonly sessionId: string;
  readonly revision: number;
}

export type Opening = 'greybox' | 'rival';

type RequestBody =
  /**
   * `opening: 'greybox'` starts with the greybox's discoveries (GDD section 08); `'rival'` starts a rival game, with the
   * village upriver sharing the aquifer (Phase 8 decision 1).
   */
  /** `founding` starts a campaign's later settlement among the earlier one's ruins (Phase 9 decision 1). */
  | { readonly type: 'Init'; readonly seed: string; readonly opening?: Opening; readonly founding?: Founding }
  | { readonly type: 'Queue'; readonly command: Command }
  /** Also starts the clock when it is paused. */
  | { readonly type: 'SetSpeed'; readonly speed: Speed }
  | { readonly type: 'Pause' }
  | { readonly type: 'Checkpoint' }
  /**
   * Loads the nearest save at or before `tick`, or the latest one, and pauses. With `replay`, the commands logged after
   * that save are applied again at their recorded ticks. Without it, play starts afresh from the save. `branchId` puts
   * that branch in play first, and `slot` names one of its saves exactly (Phase 6 Task 3). Opening forks nothing; the
   * first command, or a checkpoint of a future the log does not hold, forks a new branch there (decision 1).
   */
  | { readonly type: 'Restore'; readonly tick?: Tick; readonly replay: boolean; readonly branchId?: string; readonly slot?: number }
  /** Asks which saves Restore could open. Answered with Saves. */
  | { readonly type: 'ListSaves' }
  /** Names the moment: a save kept outside the rotation (Phase 6 Task 2, GDD "Compare two futures" step 1). */
  | { readonly type: 'Bookmark'; readonly name: string }
  /**
   * Starts the comparison job (Phase 6 Task 5): two saves aligned at `day`, or at the last day both reached. It only
   * reads. Answered with Progress after each step, then Comparison, or Progress marked canceled after CancelJob.
   */
  | { readonly type: 'Compare'; readonly jobId: number; readonly a: Place; readonly b: Place; readonly day?: number }
  | { readonly type: 'CancelJob'; readonly jobId: number }
  /** Phase 6 Task 9: the file of one save, or without a place the save that would open. Answered with Exported. */
  | { readonly type: 'Export'; readonly branchId?: string; readonly slot?: number }
  /** Stores an exported save as a branch of its own and opens it, paused. May be a session's first request. */
  | { readonly type: 'Import'; readonly text: string }
  /** Forks a save made under other rules into a branch played under these, tagged with both (Phase 6 Task 8). */
  | { readonly type: 'ContinueUnderRules'; readonly branchId: string; readonly slot: number }
  /** Removes one save the player chose and confirmed: the only way a save goes (Phase 6 Task 4). Answered with Saves. */
  | { readonly type: 'DeleteSave'; readonly branchId: string; readonly slot: number }
  /** Sent after a gap in the deltas. */
  | { readonly type: 'RequestFullState' };
export type Request = RequestBody & Packet;

/**
 * Never sent in a delta: the first four never change, and the rest only grow, so their new entries are sent instead.
 * branchId is sent: the first command after going back moves play to a new branch (Phase 6 decision 1).
 */
// drawSeed exists only on a forecast trial's copy, which never reaches a play session (Phase 7 Task 1).
type Unsent = 'schemaVersion' | 'rulesHash' | 'seed' | 'drawSeed' | 'map' | 'ledger' | 'shortages';
export type Changes = Partial<Omit<World, Unsent>>;

type ResponseBody =
  /** `readOnly`: the save opened was made under other rules, so it can be looked at and compared, not played. */
  | { readonly type: 'Ready'; readonly readOnly?: { readonly rulesVersion: string; readonly branchId: string; readonly slot: number } }
  /** The command was applied at `tick`, which is the tick in the log. */
  | { readonly type: 'Ack'; readonly seq: number; readonly tick: Tick; readonly queueId?: ProjectId }
  | {
      readonly type: 'Reject'; readonly seq: number; readonly tick: Tick;
      readonly reason: CommandRefusal | 'stale-sequence' | 'read-only' | `insufficient-${string}`;
    }
  | {
      readonly type: 'Delta';
      /** The revision this builds on. A UI at any other revision has missed something. */
      readonly baseRevision: number;
      readonly changes: Changes;
      readonly appended: { readonly ledger: readonly LedgerEntry[]; readonly shortages: readonly Shortage[] };
      /** Ticks the worker is behind the chosen speed. */
      readonly lag: number;
      /** The state hash, when this delta ends at a checkpoint. */
      readonly hash?: string;
    }
  | { readonly type: 'FullState'; readonly world: World; readonly hash: string }
  /** The ticks of the usable saves on the branch in play, newest first, and every save of every branch. */
  | {
      readonly type: 'Saves'; readonly ticks: readonly Tick[]; readonly entries: readonly SaveEntry[];
      /** Every fork made, in order, and the branch in play, so the list can show lineage. */
      readonly branches: { readonly branches: readonly Branch[]; readonly current: string };
    }
  | { readonly type: 'Progress'; readonly jobId: number; readonly done: number; readonly total: number; readonly canceled?: true }
  | { readonly type: 'Comparison'; readonly comparison: Comparison }
  | { readonly type: 'Exported'; readonly fileName: string; readonly text: string }
  /** A fatal fault stops the clock until the next Init or Restore. Otherwise only the packet was bad. */
  | { readonly type: 'Fault'; readonly message: string; readonly fatal: boolean }
  /**
   * Phase 8 decision 4: the clock stopped itself on the boundary just before the year's close, so the water review can
   * be answered before it is held. Playing on runs the review.
   */
  | { readonly type: 'Held'; readonly reason: 'water-review'; readonly tick: Tick };
export type Response = ResponseBody & Packet;

/** How the Fault begins when a save could not be written. The game goes on, and the next Checkpoint tries again. */
export const AUTOSAVE_STOPPED = 'autosave stopped';

/** The Fault a Restore gets when nothing was ever saved, so the UI can start a new island without asking. */
export const NO_SAVED_GAME = 'there is no saved game';

/** A packet before its sender adds the session and revision. */
export type RequestContent = RequestBody;
export type ResponseContent = ResponseBody;

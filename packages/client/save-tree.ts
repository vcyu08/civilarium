import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Branch, Tick } from '@civilarium/contracts';
import { ROOT } from '@civilarium/runtime/messages';
import type { SaveEntry } from '@civilarium/runtime/messages';

// Phase 6 Task 4: the saves by lineage. Main is the first line; each fork sits under the branch it came from.

/** Each tick is a quarter of a day (TDD section 02). Autosaves fall at the start of a day, so most need no hour. */
export function whenText(tick: Tick): string {
  const quarter = tick % TICKS_PER_DAY;
  const day = `Day ${dayOfTick(tick)}`;
  return quarter === 0 ? day : `${day}, ${String((quarter * 24) / TICKS_PER_DAY).padStart(2, '0')}:00`;
}

export interface SaveLeaf {
  readonly entry: SaveEntry;
  /** What the open button says, and what the delete question names. */
  readonly label: string;
}

export interface BranchNode {
  readonly id: string;
  readonly label: string;
  /** The branch in play. */
  readonly playing: boolean;
  /** Newest first. */
  readonly saves: readonly SaveLeaf[];
  readonly children: readonly BranchNode[];
}

const leafLabel = (entry: SaveEntry): string => {
  const when = whenText(entry.tick);
  const base = entry.name !== null ? `${entry.name}, ${when}` : entry.slot === ROOT ? `Start, ${when}` : when;
  // Phase 6 Task 8: a save from other rules says which, since it opens read-only.
  return entry.otherRules === null ? base : `${base} (rules ${entry.otherRules}, read-only)`;
};

/** A branch continued under these rules from a save made under others says both (Phase 6 Task 8). */
const rulesNote = (branch: Branch): string => {
  const from = branch.scenario.find((f) => f.startsWith('rules-from:'))?.slice('rules-from:'.length);
  const to = branch.scenario.find((f) => f.startsWith('rules-to:'))?.slice('rules-to:'.length);
  return from && to ? `, continued under rules ${to} from rules ${from}` : '';
};

/**
 * Phase 6 Task 6: the bookmarks of the history in play, newest first: this branch's up to `now`, and each ancestor's
 * up to the fork this line took from it. Bookmarks of other futures belong to their own chronicles.
 */
export function historyBookmarks(branches: readonly Branch[], entries: readonly SaveEntry[], current: string, now: Tick): SaveEntry[] {
  const limits = new Map<string, number>([[current, now]]);
  for (let id = current; ;) {
    const record = branches.find((b) => b.id === id);
    if (!record?.parentId) break;
    limits.set(record.parentId, Math.min(record.forkTick, limits.get(id) ?? now));
    id = record.parentId;
  }
  return entries
    .filter((e) => e.name !== null && e.problem === null && e.tick <= (limits.get(e.branchId) ?? -1))
    .sort((a, b) => b.tick - a.tick || b.slot - a.slot);
}

/** What a branch is called everywhere. */
export const branchName = (id: string): string => (id === 'main' ? 'First line' : `Branch ${id.slice(1)}`);

export function saveTree(branches: readonly Branch[], entries: readonly SaveEntry[], current: string): BranchNode {
  const node = (id: string, label: string): BranchNode => ({
    id, label, playing: id === current,
    saves: entries.filter((e) => e.branchId === id).sort((a, b) => b.tick - a.tick || b.slot - a.slot).map((entry) => ({ entry, label: leafLabel(entry) })),
    children: branches.filter((b) => b.parentId === id).map((b) => node(b.id, `${branchName(b.id)}, from ${whenText(b.forkTick)}${rulesNote(b)}`)),
  });
  return node('main', branchName('main'));
}

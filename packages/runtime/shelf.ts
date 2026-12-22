import type { Branch, Command, LoggedCommand, Tick, World } from '@civilarium/contracts';

/** TDD section 10. */
export interface Save {
  readonly tick: Tick;
  readonly snapshot: World;
  /** The rules and balance tables the game was played under. */
  readonly contentHash: string;
  /** How many logged commands are already in the snapshot. */
  readonly logCursor: number;
  /** SHA-256 of the snapshot's canonical bytes. */
  readonly checksum: string;
  /** The engine's version name when it was made (Phase 6 Task 2). */
  readonly rulesVersion: string;
  /** A bookmark's name; autosaves have none. */
  readonly name?: string;
}

/** GDD "Compare two futures" step 1: what a save shows. Stocks in milliunits; households with someone living. */
export interface SaveCard {
  readonly name: string | null;
  readonly tick: Tick;
  readonly seed: string;
  readonly rules: string;
  readonly stocks: { readonly food: number; readonly water: number; readonly wood: number; readonly stone: number; readonly fish: number; readonly forest: number };
  readonly households: number;
}

/** One save as the list shows it: where it is kept, its card, and why it cannot be opened, if it cannot. */
export interface SaveEntry {
  readonly branchId: string;
  readonly slot: number;
  readonly tick: Tick;
  readonly name: string | null;
  readonly card: SaveCard;
  readonly problem: string | null;
  /** The rules version of a save made under other rules, which opens read-only (Phase 6 Task 8); null under these. */
  readonly otherRules: string | null;
}

/** The root branch. A new game starts on it, and it has no Branch record. */
export const MAIN = 'main';

/** One branch's saves and its own commands. */
export interface Stored {
  readonly saves: readonly { readonly slot: number; readonly save: Save }[];
  readonly active: number | null;
  /** The branch's own commands, from position `commandsFrom` on; before that they are its parent's. */
  readonly commands: readonly LoggedCommand<Command>[];
  readonly commandsFrom: number;
}

/** Parts are applied in this order, and all of them or none. */
export interface Change {
  /** Empties everything first: every branch, its record and its saves. */
  readonly clear?: boolean;
  /** Records a new branch (Phase 6 Task 1). Records are never changed afterwards. */
  readonly addBranch?: Branch;
  /** The branch in play when the game is next opened. */
  readonly current?: string;
  /** The branch the parts below change; MAIN when absent. */
  readonly branch?: string;
  /** Drops the branch's own commands from this position on. */
  readonly keepCommands?: number;
  readonly dropSlots?: readonly number[];
  readonly append?: { readonly from: number; readonly entries: readonly LoggedCommand<Command>[] };
  readonly save?: { readonly slot: number; readonly save: Save };
  readonly active?: number | null;
}

/** Where saves are kept. It only stores; SaveFile decides what to store. */
export interface Shelf {
  read(branch?: string): Promise<Stored>;
  readSave(slot: number, branch?: string): Promise<Save | null>;
  apply(change: Change): Promise<void>;
  /** Every branch record, in the order made, and the branch in play. */
  branches(): Promise<{ readonly branches: readonly Branch[]; readonly current: string }>;
}

/** The position a branch's own commands start from: its fork's log position, 0 for main. */
export const commandsFromOf = (branches: readonly Branch[], branch: string): number =>
  branches.find((b) => b.id === branch)?.commandCursor ?? 0;

/** Commands kept from `from`, up to the first hole: a hole would shift every later command. */
export function contiguous<T>(from: number, entries: readonly (readonly [number, T])[]): T[] {
  const sorted = [...entries].sort(([a], [b]) => a - b);
  const hole = sorted.findIndex(([position], i) => position !== from + i);
  return (hole === -1 ? sorted : sorted.slice(0, hole)).map(([, entry]) => entry);
}

interface Lane {
  readonly saves: Map<number, Save>;
  readonly commands: Map<number, LoggedCommand<Command>>;
  active: number | null;
}
const lane = (): Lane => ({ saves: new Map(), commands: new Map(), active: null });

/** For headless runs and tests. */
export class MemoryShelf implements Shelf {
  #lanes = new Map<string, Lane>();
  #branches: Branch[] = [];
  #current = MAIN;

  #lane(branch: string): Lane {
    let found = this.#lanes.get(branch);
    if (!found) {
      found = lane();
      this.#lanes.set(branch, found);
    }
    return found;
  }

  read(branch = MAIN): Promise<Stored> {
    const { saves, commands, active } = this.#lanes.get(branch) ?? lane();
    const from = commandsFromOf(this.#branches, branch);
    return Promise.resolve(structuredClone({
      saves: [...saves].sort(([a], [b]) => a - b).map(([slot, save]) => ({ slot, save })),
      active,
      commands: contiguous(from, [...commands]),
      commandsFrom: from,
    }));
  }

  readSave(slot: number, branch = MAIN): Promise<Save | null> {
    return Promise.resolve(structuredClone(this.#lanes.get(branch)?.saves.get(slot) ?? null));
  }

  apply(change: Change): Promise<void> {
    const { clear, addBranch, current, branch = MAIN, keepCommands, dropSlots = [], append, save, active } = structuredClone(change);
    if (clear) { this.#lanes.clear(); this.#branches = []; this.#current = MAIN; }
    if (addBranch) this.#branches.push(addBranch);
    if (current !== undefined) this.#current = current;
    const target = this.#lane(branch);
    if (keepCommands !== undefined) for (const position of [...target.commands.keys()]) if (position >= keepCommands) target.commands.delete(position);
    for (const slot of dropSlots) target.saves.delete(slot);
    append?.entries.forEach((entry, i) => { target.commands.set(append.from + i, entry); });
    if (save) target.saves.set(save.slot, save.save);
    if (active !== undefined) target.active = active;
    return Promise.resolve();
  }

  branches(): Promise<{ readonly branches: readonly Branch[]; readonly current: string }> {
    return Promise.resolve(structuredClone({ branches: this.#branches, current: this.#current }));
  }

  copy(): MemoryShelf {
    const copy = new MemoryShelf();
    copy.#lanes = structuredClone(this.#lanes);
    copy.#branches = structuredClone(this.#branches);
    copy.#current = this.#current;
    return copy;
  }
}

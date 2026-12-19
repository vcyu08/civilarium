import type { Command, LoggedCommand, Tick, World } from '@civilarium/contracts';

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
}

export interface Stored {
  readonly saves: readonly { readonly slot: number; readonly save: Save }[];
  readonly active: number | null;
  readonly commands: readonly LoggedCommand<Command>[];
}

/** Parts are applied in this order, and all of them or none. */
export interface Change {
  /** Empties everything first. */
  readonly clear?: boolean;
  /** Drops the commands from this position on. */
  readonly keepCommands?: number;
  readonly dropSlots?: readonly number[];
  readonly append?: { readonly from: number; readonly entries: readonly LoggedCommand<Command>[] };
  readonly save?: { readonly slot: number; readonly save: Save };
  readonly active?: number | null;
}

/** Where saves are kept. It only stores; SaveFile decides what to store. */
export interface Shelf {
  read(): Promise<Stored>;
  readSave(slot: number): Promise<Save | null>;
  apply(change: Change): Promise<void>;
}

/** For headless runs and tests. */
export class MemoryShelf implements Shelf {
  #saves = new Map<number, Save>();
  #commands: LoggedCommand<Command>[] = [];
  #active: number | null = null;

  read(): Promise<Stored> {
    const saves = [...this.#saves].sort(([a], [b]) => a - b).map(([slot, save]) => ({ slot, save }));
    return Promise.resolve(structuredClone({ saves, active: this.#active, commands: this.#commands }));
  }

  readSave(slot: number): Promise<Save | null> {
    return Promise.resolve(structuredClone(this.#saves.get(slot) ?? null));
  }

  apply(change: Change): Promise<void> {
    const { clear, keepCommands, dropSlots = [], append, save, active } = structuredClone(change);
    if (clear) { this.#saves.clear(); this.#commands = []; this.#active = null; }
    if (keepCommands !== undefined) this.#commands = this.#commands.slice(0, keepCommands);
    for (const slot of dropSlots) this.#saves.delete(slot);
    append?.entries.forEach((entry, i) => { this.#commands[append.from + i] = entry; });
    if (save) this.#saves.set(save.slot, save.save);
    if (active !== undefined) this.#active = active;
    return Promise.resolve();
  }

  copy(): MemoryShelf {
    const copy = new MemoryShelf();
    copy.#saves = structuredClone(this.#saves);
    copy.#commands = structuredClone(this.#commands);
    copy.#active = this.#active;
    return copy;
  }
}

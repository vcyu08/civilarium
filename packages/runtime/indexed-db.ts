import type { Command, LoggedCommand } from '@civilarium/contracts';
import type { Change, Save, Shelf, Stored } from './shelf.ts';

const VERSION = 1;
const STORES = ['saves', 'commands', 'meta'] as const;

const asError = (error: DOMException | null): Error => error ?? new Error('the browser storage request failed');

function answer<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => { resolve(request.result); };
    request.onerror = () => { reject(asError(request.error)); };
  });
}

/** Resolves once the transaction is complete, which is later than its last request. */
function completion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => { resolve(); };
    transaction.onabort = () => { reject(asError(transaction.error)); };
  });
}

function open(name: string): Promise<IDBDatabase> {
  const request = indexedDB.open(name, VERSION);
  request.onupgradeneeded = () => {
    for (const store of STORES) request.result.createObjectStore(store);
  };
  return answer(request);
}

/** Saves by slot, commands by log position, and the active slot under "active". */
export class IndexedDbShelf implements Shelf {
  readonly #name: string;
  #database: Promise<IDBDatabase> | null = null;

  constructor(name: string) {
    this.#name = name;
  }

  async #begin(mode: IDBTransactionMode): Promise<IDBTransaction> {
    this.#database ??= open(this.#name);
    try {
      return (await this.#database).transaction(STORES, mode);
    } catch (error) {
      // Lets the next try open the database again.
      this.#database = null;
      throw error;
    }
  }

  async read(): Promise<Stored> {
    const transaction = await this.#begin('readonly');
    const saves = transaction.objectStore('saves');
    const commands = transaction.objectStore('commands');
    const [slots, kept, positions, entries, active] = await Promise.all([
      answer(saves.getAllKeys()),
      answer(saves.getAll() as IDBRequest<Save[]>),
      answer(commands.getAllKeys()),
      answer(commands.getAll() as IDBRequest<LoggedCommand<Command>[]>),
      answer(transaction.objectStore('meta').get('active') as IDBRequest<number | null | undefined>),
    ]);
    // A hole in the log would shift every later command, so nothing after one can be used.
    const hole = positions.findIndex((position, i) => position !== i);
    return {
      saves: kept.map((save, i) => ({ slot: Number(slots[i]), save })),
      active: active ?? null,
      commands: hole === -1 ? entries : entries.slice(0, hole),
    };
  }

  async readSave(slot: number): Promise<Save | null> {
    const transaction = await this.#begin('readonly');
    return await answer(transaction.objectStore('saves').get(slot) as IDBRequest<Save | undefined>) ?? null;
  }

  async apply({ clear, keepCommands, dropSlots = [], append, save, active }: Change): Promise<void> {
    const transaction = await this.#begin('readwrite');
    const done = completion(transaction);
    const saves = transaction.objectStore('saves');
    const commands = transaction.objectStore('commands');
    const meta = transaction.objectStore('meta');
    try {
      if (clear) for (const store of [saves, commands, meta]) store.clear();
      if (keepCommands !== undefined) commands.delete(IDBKeyRange.lowerBound(keepCommands));
      for (const slot of dropSlots) saves.delete(slot);
      append?.entries.forEach((entry, i) => { commands.put(entry, append.from + i); });
      if (save) saves.put(save.save, save.slot);
      if (active !== undefined) meta.put(active, 'active');
    } catch (error) {
      // Data that cannot be stored throws here instead of failing a request, and would leave the rest to commit.
      transaction.abort();
      await done.catch(() => undefined);
      throw error;
    }
    await done;
  }
}

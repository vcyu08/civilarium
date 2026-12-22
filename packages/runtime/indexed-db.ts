import type { Branch, Command, LoggedCommand } from '@civilarium/contracts';
import { commandsFromOf, contiguous, MAIN } from './shelf.ts';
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

/**
 * Saves by slot, commands by log position, and the active slot under "active", for the main branch, as before branches
 * existed. Another branch's are keyed [branch, slot] and [branch, position], and its active slot "active:<branch>", in
 * the same stores, so a fork never touches main's records (Phase 6 Task 1). Branch records are under "branches".
 */
const keyOf = (branch: string, n: number): IDBValidKey => (branch === MAIN ? n : [branch, n]);
const activeKey = (branch: string): string => (branch === MAIN ? 'active' : `active:${branch}`);
const positionOf = (key: IDBValidKey | undefined): number => Number(Array.isArray(key) ? key[1] : key);
/** One branch's keys, from `from` on. Numbers sort before arrays, so main's range never reaches another branch's. */
const rangeOf = (branch: string, from = -Infinity): IDBKeyRange =>
  (branch === MAIN ? IDBKeyRange.bound(from, Infinity) : IDBKeyRange.bound([branch, from], [branch, Infinity]));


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

  async read(branch = MAIN): Promise<Stored> {
    const transaction = await this.#begin('readonly');
    const saves = transaction.objectStore('saves');
    const commands = transaction.objectStore('commands');
    const meta = transaction.objectStore('meta');
    const range = rangeOf(branch);
    const [slots, kept, positions, entries, active, branches] = await Promise.all([
      answer(saves.getAllKeys(range)),
      answer(saves.getAll(range) as IDBRequest<Save[]>),
      answer(commands.getAllKeys(range)),
      answer(commands.getAll(range) as IDBRequest<LoggedCommand<Command>[]>),
      answer(meta.get(activeKey(branch)) as IDBRequest<number | null | undefined>),
      answer(meta.get('branches') as IDBRequest<Branch[] | undefined>),
    ]);
    const from = commandsFromOf(branches ?? [], branch);
    return {
      saves: kept.map((save, i) => ({ slot: positionOf(slots[i]), save })),
      active: active ?? null,
      commands: contiguous(from, entries.map((entry, i) => [positionOf(positions[i]), entry] as const)),
      commandsFrom: from,
    };
  }

  async readSave(slot: number, branch = MAIN): Promise<Save | null> {
    const transaction = await this.#begin('readonly');
    return await answer(transaction.objectStore('saves').get(keyOf(branch, slot)) as IDBRequest<Save | undefined>) ?? null;
  }

  async branches(): Promise<{ readonly branches: readonly Branch[]; readonly current: string }> {
    const transaction = await this.#begin('readonly');
    const meta = transaction.objectStore('meta');
    const [branches, current] = await Promise.all([
      answer(meta.get('branches') as IDBRequest<Branch[] | undefined>),
      answer(meta.get('current') as IDBRequest<string | undefined>),
    ]);
    return { branches: branches ?? [], current: current ?? MAIN };
  }

  async apply({ clear, addBranch, current, branch = MAIN, keepCommands, dropSlots = [], append, save, active }: Change): Promise<void> {
    const transaction = await this.#begin('readwrite');
    const done = completion(transaction);
    const saves = transaction.objectStore('saves');
    const commands = transaction.objectStore('commands');
    const meta = transaction.objectStore('meta');
    try {
      if (clear) for (const store of [saves, commands, meta]) store.clear();
      if (addBranch) {
        const known = await answer(meta.get('branches') as IDBRequest<Branch[] | undefined>);
        meta.put([...(clear ? [] : known ?? []), addBranch], 'branches');
      }
      if (current !== undefined) meta.put(current, 'current');
      if (keepCommands !== undefined) commands.delete(rangeOf(branch, keepCommands));
      for (const slot of dropSlots) saves.delete(keyOf(branch, slot));
      append?.entries.forEach((entry, i) => { commands.put(entry, keyOf(branch, append.from + i)); });
      if (save) saves.put(save.save, keyOf(branch, save.slot));
      if (active !== undefined) meta.put(active, activeKey(branch));
    } catch (error) {
      // Data that cannot be stored throws here instead of failing a request, and would leave the rest to commit.
      transaction.abort();
      await done.catch(() => undefined);
      throw error;
    }
    await done;
  }
}

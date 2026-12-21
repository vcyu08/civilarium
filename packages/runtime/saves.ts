import type { Command, LoggedCommand, Tick, World } from '@civilarium/contracts';
import { rulesHash, stateHash } from '@civilarium/sim-core';
import { peopleProblems } from '@civilarium/sim-systems';
import { isLoggedCommand } from './parse.ts';
import { NO_SAVED_GAME } from './protocol.ts';
import type { Save, Shelf } from './shelf.ts';

/** TDD section 10: three rotating autosaves. PHASE-6: named saves and export. */
const SLOTS = [0, 1, 2] as const;
/** Version 2 added citizens and households. PHASE-6: migrating older saves; until then they are refused, untouched. */
const SCHEMA_VERSION = 2;

/** Copies the world, so play can go on while the save is written. */
export function makeSave(world: World, logCursor: number, checksum = stateHash(world)): Save {
  return { tick: world.tick, snapshot: structuredClone(world), contentHash: world.rulesHash, logCursor, checksum };
}

/** Why a save cannot be used, or null. */
function problemWith(save: Save): string | null {
  const version = Number(save.snapshot.schemaVersion);
  if (Number.isSafeInteger(version) && version < SCHEMA_VERSION) {
    return 'this save was made by an earlier version of the game, which this one cannot open yet';
  }
  if (version !== SCHEMA_VERSION) return 'this save was made by a newer version of the game';
  if (save.contentHash !== rulesHash || save.snapshot.rulesHash !== rulesHash) return 'this save was made with different rules';
  if (save.snapshot.tick !== save.tick || stateHash(save.snapshot) !== save.checksum) return 'this save is damaged';
  // TDD section 02: broken references are refused at load. The hash is checked first, so this reads only trusted bytes.
  const [problem] = peopleProblems(save.snapshot);
  return problem === undefined ? null : `this save is damaged: ${problem}`;
}

type Summary = Pick<Save, 'tick' | 'logCursor'>;

/** Decides which save goes where (TDD section 10). Calls must not overlap. */
export class SaveFile {
  readonly #shelf: Shelf;
  /** What the shelf holds, so writing a save does not read three others. */
  #index: { readonly slots: Map<number, Summary>; active: number | null } | null = null;

  constructor(shelf: Shelf) {
    this.#shelf = shelf;
  }

  async #load(): Promise<{ readonly slots: Map<number, Summary>; active: number | null }> {
    if (this.#index) return this.#index;
    const { saves, active } = await this.#shelf.read();
    this.#index = { slots: new Map(saves.map(({ slot, save }) => [slot, { tick: save.tick, logCursor: save.logCursor }])), active };
    return this.#index;
  }

  /** Writes new log entries and perhaps a save in one transaction. The save is read back before it becomes active. */
  async write(from: number, entries: readonly LoggedCommand<Command>[], save?: Save): Promise<void> {
    if (!save) {
      if (entries.length > 0) await this.#shelf.apply({ append: { from, entries } });
      return;
    }
    const index = await this.#load();
    const age = (slot: number): number => index.slots.get(slot)?.tick ?? -1;
    // The active save must survive a failed write, so the oldest of the others makes way. An empty slot goes first.
    const [slot = 0] = SLOTS.filter((s) => s !== index.active).sort((a, b) => age(a) - age(b) || a - b);
    await this.#shelf.apply({ append: { from, entries }, save: { slot, save } });
    index.slots.set(slot, { tick: save.tick, logCursor: save.logCursor });
    const stored = await this.#shelf.readSave(slot);
    if (!stored || problemWith(stored) !== null) throw new Error('the save could not be read back');
    await this.#shelf.apply({ active: slot });
    index.active = slot;
  }

  /** Drops what came after a point in the game: the commands from a position on, and every save made later. */
  async truncate(commands: number, after: Tick): Promise<void> {
    const index = await this.#load();
    const dropSlots = SLOTS.filter((slot) => {
      const save = index.slots.get(slot);
      return save !== undefined && (save.logCursor > commands || save.tick > after);
    });
    for (const slot of dropSlots) index.slots.delete(slot);
    const [latest = null] = [...index.slots].sort(([, a], [, b]) => b.tick - a.tick).map(([slot]) => slot);
    const active = index.active !== null && index.slots.has(index.active) ? index.active : latest;
    await this.#shelf.apply({ keepCommands: commands, dropSlots, active });
    index.active = active;
  }

  async clear(): Promise<void> {
    await this.#shelf.apply({ clear: true });
    this.#index = { slots: new Map(), active: null };
  }

  /** The ticks of the usable saves, newest first. */
  async ticks(): Promise<Tick[]> {
    const { saves } = await this.#shelf.read();
    return [...new Set(saves.filter(({ save }) => problemWith(save) === null).map(({ save }) => save.tick))].sort((a, b) => b - a);
  }

  /**
   * Finds the nearest usable save at or before a tick, or the active one. A save that fails its checks is passed over
   * but never deleted. If none is left, the first one's problem is the reason given.
   */
  async load(before?: Tick): Promise<{ readonly save: Save; readonly commands: readonly LoggedCommand<Command>[] }> {
    const { saves, active, commands } = await this.#shelf.read();
    const inOrder = saves
      .filter(({ save }) => before === undefined || save.tick <= before)
      .sort((a, b) => (before === undefined ? Number(b.slot === active) - Number(a.slot === active) : 0)
        || b.save.tick - a.save.tick || b.save.logCursor - a.save.logCursor);
    if (inOrder.length === 0) throw new Error(NO_SAVED_GAME);
    let reason: string | null = null;
    for (const { save } of inOrder) {
      const problem = problemWith(save)
        ?? (save.logCursor > commands.length || !commands.every(isLoggedCommand) ? 'the command log of this save is damaged' : null);
      if (problem === null) return { save, commands };
      reason ??= problem;
    }
    throw new Error(reason ?? NO_SAVED_GAME);
  }
}

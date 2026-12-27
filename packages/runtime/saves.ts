import { dayOfTick } from '@civilarium/contracts';
import type { Branch, Command, LoggedCommand, Tick, World } from '@civilarium/contracts';
import { balance, currentRulesFor, HALL, rulesVersion, stateHash, stockLevel } from '@civilarium/sim-core';
import { peopleProblems } from '@civilarium/sim-systems';
import { isLoggedCommand } from './parse.ts';
import { NO_SAVED_GAME } from './protocol.ts';
import { exportText, parseExport } from './export.ts';
import { migrated } from './migrate.ts';
import type { Migrated } from './migrate.ts';
import { MAIN } from './shelf.ts';
import type { Save, SaveCard, SaveEntry, Shelf } from './shelf.ts';

/** TDD section 10: three rotating autosaves. Named saves and export came in Phase 6. */
const SLOTS = [0, 1, 2] as const;
/** Version 2 added citizens and households, version 3 the branch ID. Older saves are migrated one version at a time (migrate.ts, Phase 6 Task 7). */

/** Copies the world, so play can go on while the save is written. A name makes it a bookmark. */
export function makeSave(world: World, logCursor: number, checksum = stateHash(world), name?: string): Save {
  return {
    tick: world.tick, snapshot: structuredClone(world), contentHash: world.rulesHash, logCursor, checksum, rulesVersion,
    ...(name === undefined ? {} : { name }),
  };
}

/** Branches are numbered: main is 1, b2 the next, and so on. An imported branch keeps its number (Phase 6 Task 9). */
const branchNumber = (id: string): number => (id === MAIN ? 1 : Number(id.slice(1)) || 1);
/** The number the next branch takes: one past the highest in use, so none is ever reused. */
export const nextBranchNumber = (branches: readonly Branch[]): number => Math.max(1, ...branches.map((b) => branchNumber(b.id))) + 1;

/** A fork's first save, at the fork point. Like a bookmark, rotation and cutting back never take it. */
export const ROOT = 99;

/** Bookmarks take slots from here up, outside the rotation, and are never dropped but by the player (decision 2). */
export const FIRST_BOOKMARK = 100;
const isBookmark = (slot: number): boolean => slot >= FIRST_BOOKMARK;

/**
 * How a save's rules are shown (Phase 9 Task 8, the designer's option A): the version name and the first 8 characters
 * of its rules hash. A name can stay while the rules change, as the rival's numbers did; the hash always moves.
 */
export const rulesLabel = (save: Pick<Save, 'contentHash'> & { readonly rulesVersion?: string }): string =>
  `${save.rulesVersion ?? 'unknown'} · ${save.contentHash.slice(0, 8)}`;

/** The GDD's four facts, read from the snapshot. */
export function saveCard(save: Save): SaveCard {
  const world = save.snapshot;
  const hall = (commodity: 'food' | 'water' | 'wood' | 'stone') => (world.accounts[HALL] ? balance(world, HALL, commodity) : 0);
  return {
    name: save.name ?? null, tick: save.tick, seed: world.seed, rules: rulesLabel(save),
    stocks: { food: hall('food'), water: hall('water'), wood: hall('wood'), stone: hall('stone'), fish: stockLevel(world, 'fish'), forest: stockLevel(world, 'forest') },
    households: world.households.filter((h) => h.memberIds.length > 0).length,
  };
}

/**
 * The save as this version opens it, migrated on a copy if it is older (Phase 6 Task 7), or why it cannot be used.
 * A migrated copy is checked here exactly as a current save is.
 */
export type Readable = { readonly ok: true; readonly save: Save; readonly otherRules: string | null } | { readonly ok: false; readonly problem: string };

/**
 * With `otherRules`, a save made under other rules is readable too, and says which (Phase 6 Task 8, decision 4): it may
 * be looked at and compared, never played under these rules.
 */
export function readable(stored: Save, { otherRules = false } = {}): Readable {
  const result: Migrated = migrated(stored);
  if (!result.ok) return result;
  const { save } = result;
  const refuse = (problem: string): Readable => ({ ok: false, problem });
  // Phase 8: a rival save is checked against the rival game's rules, an island save against the island's.
  const current = currentRulesFor(save.snapshot);
  const other = save.contentHash !== current || save.snapshot.rulesHash !== current;
  if (other && !otherRules) return refuse('this save was made with different rules');
  if (save.snapshot.tick !== save.tick || stateHash(save.snapshot) !== save.checksum) return refuse('this save is damaged');
  // TDD section 02: broken references are refused at load. The hash is checked first, so this reads only trusted bytes.
  const [problem] = peopleProblems(save.snapshot);
  if (problem !== undefined) return refuse(`this save is damaged: ${problem}`);
  return { ok: true, save, otherRules: other ? rulesLabel(save) : null };
}

/** Why a save cannot be used, or null. */
function problemWith(save: Save, otherRules = false): string | null {
  const result = readable(save, { otherRules });
  return result.ok ? null : result.problem;
}

type Summary = Pick<Save, 'tick' | 'logCursor'>;

/**
 * Decides which save goes where (TDD section 10), on the branch in play. Calls must not overlap. Other branches are
 * only read, for the commands a fork shares with its parent (Phase 6 Task 1).
 */
export class SaveFile {
  readonly #shelf: Shelf;
  /** The branch in play, once read from the shelf, and what it holds, so writing a save does not read three others. */
  #branch: string | null = null;
  #index: { readonly slots: Map<number, Summary>; active: number | null } | null = null;
  /** A change of branch still being stored. */
  #pending: Promise<void> = Promise.resolve();

  constructor(shelf: Shelf) {
    this.#shelf = shelf;
  }

  async #current(): Promise<string> {
    await this.#pending;
    this.#branch ??= (await this.#shelf.branches()).current;
    return this.#branch;
  }

  /** The branch in play. */
  async branch(): Promise<string> {
    return this.#current();
  }

  /** Removes one save the player chose (Phase 6 Task 4). Nothing else is touched: no log entry, no other save. */
  async remove(branch: string, slot: number): Promise<void> {
    await this.#pending;
    const { saves, active } = await this.#shelf.read(branch);
    if (!saves.some((s) => s.slot === slot)) throw new Error(`no such save: ${branch} slot ${slot}`);
    const [newest = null] = saves.filter((s) => s.slot !== slot).sort((a, b) => b.save.tick - a.save.tick).map((s) => s.slot);
    await this.#shelf.apply({ branch, dropSlots: [slot], active: active === slot ? newest : active });
    if (branch === await this.#current()) this.#index = null;
  }

  /** One save and its branch's whole log, read without putting that branch in play (Phase 6 Task 5). */
  async peek(branch: string, slot: number): Promise<{ readonly save: Save; readonly commands: readonly LoggedCommand<Command>[]; readonly otherRules: string | null }> {
    await this.#pending;
    const found = (await this.#shelf.read(branch)).saves.find((s) => s.slot === slot);
    if (!found) throw new Error(`no such save: ${branch} slot ${slot}`);
    const result = readable(found.save, { otherRules: true });
    if (!result.ok) throw new Error(result.problem);
    return { save: result.save, commands: await this.#log(branch, (await this.#shelf.branches()).branches), otherRules: result.otherRules };
  }

  /** Every fork and the branch in play. */
  async lineage(): Promise<{ readonly branches: readonly Branch[]; readonly current: string }> {
    await this.#pending;
    return { branches: (await this.#shelf.branches()).branches, current: await this.#current() };
  }

  /** How many forks have been made, so the session can name the next one before storage catches up. */
  async nextBranch(): Promise<number> {
    await this.#pending;
    return nextBranchNumber((await this.#shelf.branches()).branches);
  }

  /** Phase 6 Task 9 (decision 6): one save with its branch's whole log and record, as canonical JSON. */
  async exportSave(place?: { readonly branchId: string; readonly slot: number }): Promise<{ readonly fileName: string; readonly text: string }> {
    await this.#pending;
    const branchId = place?.branchId ?? await this.#current();
    const { branches } = await this.#shelf.branches();
    const { saves, active } = await this.#shelf.read(branchId);
    // Without a place, the save that would open: the active one, else the newest that can be read.
    const ordered = [...saves].sort((a, b) => Number(b.slot === active) - Number(a.slot === active) || b.save.tick - a.save.tick);
    const found = place ? saves.find((s) => s.slot === place.slot) : ordered.find((s) => readable(s.save, { otherRules: true }).ok);
    if (!found) throw new Error(`no such save: ${branchId}${place ? ` slot ${place.slot}` : ''}`);
    const commands = (await this.#log(branchId, branches)).slice(0, found.save.logCursor);
    const text = exportText({ save: found.save, commands, branch: branches.find((b) => b.id === branchId) ?? null });
    return { fileName: `civilarium-${found.save.snapshot.seed}-${branchId}-day-${dayOfTick(found.save.tick)}.json`, text };
  }

  /**
   * Phase 6 Task 9: stores an exported save as a branch of its own and puts it in play. It keeps its id when that is
   * free here, so its world is byte for byte the one exported; otherwise it takes the next number. Nothing is replaced.
   */
  async importSave(text: string): Promise<string> {
    await this.#pending;
    const { save, commands, branch: record } = parseExport(text);
    const readableSave = readable(save, { otherRules: true });
    if (!readableSave.ok) throw new Error(readableSave.problem);
    const { branches } = await this.#shelf.branches();
    const own = save.snapshot.branchId;
    const taken = own === MAIN
      ? (await this.#shelf.read(MAIN)).saves.length > 0 || (await this.#shelf.read(MAIN)).commands.length > 0
      : branches.some((b) => b.id === own) || !/^b\d+$/.test(own);
    const id = taken ? `b${nextBranchNumber(branches)}` : own;
    const world: World = id === own ? save.snapshot : { ...structuredClone(save.snapshot), branchId: id };
    // Stored again under its new branch, it keeps the rules version it was made under (Civilarium 1.3 Task 1).
    // A save with no version recorded reads as unknown, as rulesLabel already names it.
    const versioned: Save = { ...makeSave(world, save.logCursor), rulesVersion: save.rulesVersion ?? 'unknown' };
    const stored: Save = id === own ? save : save.name === undefined ? versioned : { ...versioned, name: save.name };
    const slot = id === MAIN ? SLOTS[0] : ROOT;
    await this.#shelf.apply({
      ...(id === MAIN ? {} : {
        addBranch: {
          id, parentId: null, forkTick: save.tick, snapshotHash: save.checksum, rulesHash: save.contentHash, commandCursor: 0,
          scenario: [`imported:${record?.id ?? own}`],
        },
      }),
      current: id, branch: id, append: { from: 0, entries: commands }, save: { slot, save: stored }, active: slot,
    });
    this.#branch = id;
    this.#index = null;
    return id;
  }

  /** Puts another branch in play; the shelf remembers it for the next opening. */
  use(branch: string): void {
    this.#branch = branch;
    this.#index = null;
    this.#pending = this.#pending.then(() => this.#shelf.apply({ current: branch }));
  }

  async #load(): Promise<{ readonly slots: Map<number, Summary>; active: number | null }> {
    const branch = await this.#current();
    if (this.#index) return this.#index;
    const { saves, active } = await this.#shelf.read(branch);
    this.#index = { slots: new Map(saves.map(({ slot, save }) => [slot, { tick: save.tick, logCursor: save.logCursor }])), active };
    return this.#index;
  }

  /** Writes new log entries and perhaps a save in one transaction. The save is read back before it becomes active. */
  async write(from: number, entries: readonly LoggedCommand<Command>[], save?: Save): Promise<void> {
    const branch = await this.#current();
    if (!save) {
      if (entries.length > 0) await this.#shelf.apply({ branch, append: { from, entries } });
      return;
    }
    const index = await this.#load();
    const age = (slot: number): number => index.slots.get(slot)?.tick ?? -1;
    // The active save must survive a failed write, so the oldest of the others makes way. An empty slot goes first.
    // A bookmark takes the next slot of its own instead.
    const [slot = 0] = save.name !== undefined
      ? [Math.max(FIRST_BOOKMARK - 1, ...[...index.slots.keys()].filter(isBookmark)) + 1]
      : SLOTS.filter((s) => s !== index.active).sort((a, b) => age(a) - age(b) || a - b);
    await this.#shelf.apply({ branch, append: { from, entries }, save: { slot, save } });
    index.slots.set(slot, { tick: save.tick, logCursor: save.logCursor });
    const stored = await this.#shelf.readSave(slot, branch);
    if (!stored || problemWith(stored) !== null) throw new Error('the save could not be read back');
    await this.#shelf.apply({ branch, active: slot });
    index.active = slot;
  }

  /** Drops what came after a point in the game on this branch: its own commands from a position on, and later saves. */
  async truncate(commands: number, after: Tick): Promise<void> {
    const branch = await this.#current();
    const index = await this.#load();
    const dropSlots = SLOTS.filter((slot) => {
      const save = index.slots.get(slot);
      return save !== undefined && (save.logCursor > commands || save.tick > after);
    });
    for (const slot of dropSlots) index.slots.delete(slot);
    const [latest = null] = [...index.slots].sort(([, a], [, b]) => b.tick - a.tick).map(([slot]) => slot);
    const active = index.active !== null && index.slots.has(index.active) ? index.active : latest;
    await this.#shelf.apply({ branch, keepCommands: commands, dropSlots, active });
    index.active = active;
  }

  /** A new game: every branch goes, and play starts on main. */
  async clear(): Promise<void> {
    await this.#pending;
    await this.#shelf.apply({ clear: true });
    this.#branch = MAIN;
    this.#index = { slots: new Map(), active: null };
  }

  /** The ticks of the usable saves on this branch, newest first. */
  async ticks(): Promise<Tick[]> {
    const { saves } = await this.#shelf.read(await this.#current());
    return [...new Set(saves.filter(({ save }) => problemWith(save) === null).map(({ save }) => save.tick))].sort((a, b) => b - a);
  }

  /** Every save of every branch, main first, then forks in the order made; newest first within a branch. */
  async catalog(): Promise<SaveEntry[]> {
    await this.#pending;
    const { branches } = await this.#shelf.branches();
    const lists = await Promise.all([MAIN, ...branches.map((b) => b.id)].map(async (branchId) => {
      const { saves } = await this.#shelf.read(branchId);
      return saves.map(({ slot, save }): SaveEntry => ({
        branchId, slot, tick: save.tick, name: save.name ?? null, card: saveCard(save), problem: problemWith(save, true),
        otherRules: ((r) => (r.ok ? r.otherRules : null))(readable(save, { otherRules: true })),
      })).sort((a, b) => b.tick - a.tick || b.slot - a.slot);
    }));
    return lists.flat();
  }

  /** A branch's whole log: its parent's first `commandCursor` commands, then its own, up to the first hole. */
  async #log(branch: string, branches: readonly Branch[]): Promise<LoggedCommand<Command>[]> {
    const { commands, commandsFrom } = await this.#shelf.read(branch);
    const record = branches.find((b) => b.id === branch);
    const prefix = record?.parentId == null ? [] : (await this.#log(record.parentId, branches)).slice(0, record.commandCursor);
    // A parent cut short cannot lend the commands the fork was made with.
    return prefix.length === commandsFrom ? [...prefix, ...commands] : prefix;
  }

  /**
   * Finds the nearest usable save at or before a tick, or the active one, with the branch's whole log. A save that
   * fails its checks is passed over but never deleted. If none is left, the first one's problem is the reason given.
   */
  /** A save from other rules is opened only when none from these rules can be (Phase 6 Task 8), and says so. */
  async load(before?: Tick, slot?: number): Promise<{ readonly save: Save; readonly commands: readonly LoggedCommand<Command>[]; readonly otherRules: string | null; readonly slot: number }> {
    const branch = await this.#current();
    const { saves, active } = await this.#shelf.read(branch);
    const commands = await this.#log(branch, (await this.#shelf.branches()).branches);
    const inOrder = saves
      .filter(({ save, slot: kept }) => (slot === undefined || kept === slot) && (before === undefined || save.tick <= before))
      .sort((a, b) => (before === undefined ? Number(b.slot === active) - Number(a.slot === active) : 0)
        || b.save.tick - a.save.tick || b.save.logCursor - a.save.logCursor);
    if (inOrder.length === 0) throw new Error(NO_SAVED_GAME);
    let reason: string | null = null;
    for (const otherRules of [false, true]) {
      for (const { save: stored, slot: kept } of inOrder) {
        const result = readable(stored, { otherRules });
        const problem = result.ok
          ? (stored.logCursor > commands.length || !commands.every(isLoggedCommand) ? 'the command log of this save is damaged' : null)
          : result.problem;
        if (result.ok && problem === null) return { save: result.save, commands, otherRules: result.otherRules, slot: kept };
        if (!otherRules) reason ??= problem;
      }
    }
    throw new Error(reason ?? NO_SAVED_GAME);
  }

  /**
   * Phase 6 Task 1: forks the game at a save of the branch in play. The new branch records the save's tick, checksum,
   * rules and log position; its world is the save's, on the new branch, with entity IDs continuing from it. The fork's
   * first save and the record are written together, and the fork is put in play. The parent is never written again.
   */
  /**
   * `under` plays the fork under these rules rather than the save's, tagged in its scenario flags (Phase 6 Task 8); the
   * record still names the save it came from by that save's own checksum.
   */
  async fork(save: Save, id?: string, under?: { readonly rulesHash: string; readonly scenario: readonly string[] }): Promise<{ readonly branch: Branch; readonly world: World }> {
    const parentId = await this.#current();
    const { branches } = await this.#shelf.branches();
    const branch: Branch = {
      id: id ?? `b${nextBranchNumber(branches)}`, parentId, forkTick: save.tick, snapshotHash: save.checksum, rulesHash: under?.rulesHash ?? save.contentHash,
      commandCursor: save.logCursor, scenario: under?.scenario ?? [],
    };
    const world: World = { ...structuredClone(save.snapshot), branchId: branch.id, ...(under ? { rulesHash: under.rulesHash } : {}) };
    // The fork point is the branch's root: kept outside the rotation, so the branch can always be replayed from it.
    await this.#shelf.apply({
      addBranch: branch, current: branch.id, branch: branch.id, save: { slot: ROOT, save: makeSave(world, save.logCursor) }, active: ROOT,
    });
    this.#branch = branch.id;
    this.#index = { slots: new Map([[ROOT, { tick: save.tick, logCursor: save.logCursor }]]), active: ROOT };
    return { branch, world: structuredClone(world) };
  }
}

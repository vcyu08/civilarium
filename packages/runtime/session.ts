import { DAYS_PER_MONTH, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Command, LoggedCommand, Tick, World } from '@civilarium/contracts';
import { advance, applyCommand, canonicalText, createVillage, currentRulesFor, GREYBOX_KNOWN, knownFromStart, reviewDue, rulesVersion, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { Pacer } from './pacer.ts';
import { parseRequest } from './parse.ts';
import { AUTOSAVE_STOPPED } from './protocol.ts';
import type { Changes, Request, Response, ResponseContent } from './protocol.ts';
import { alignedDay, changedSettings, partingTick, seriesFor, startDay } from './compare.ts';
import type { Place } from './compare.ts';
import { makeSave, rulesLabel, SaveFile } from './saves.ts';
import type { Save, Shelf } from './shelf.ts';

/** TDD section 10: a checkpoint every 30 days. */
const CHECKPOINT_TICKS = DAYS_PER_MONTH * TICKS_PER_DAY;

/** The parts of the world a delta sends whole when they change. Listed so that a new part cannot be forgotten. */
const deltaParts = Object.keys({
  tick: true, branchId: true, nextId: true, revision: true, lastSequence: true, accounts: true, buildings: true, queue: true,
  tileRevisions: true, edgeRevisions: true, edges: true, topologyVersion: true,
  citizens: true, households: true, events: true, research: true, discoveries: true, policy: true, pendingPolicy: true, foodPrice: true, payroll: true,
  trust: true, lowTrustMonths: true, proposals: true, lastFired: true, extraPlaces: true, victory: true, harvestShortfalls: true, effects: true,
  rival: true, development: true, campaign: true,
} satisfies Record<keyof Changes, true>) as (keyof Changes)[];

interface Sent {
  revision: number;
  ledger: number;
  shortages: number;
  readonly parts: Map<keyof Changes, string>;
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The worker's side of the protocol (TDD section 10). It owns the world and the command log, and is handed the time
 * and a way to reply, so tests can run it without a worker.
 */
export class Session {
  readonly #reply: (response: Response) => void;
  readonly #pacer = new Pacer();
  #sessionId = '';
  #world: World | null = null;
  #log: LoggedCommand<Command>[] = [];
  #failed = false;
  #sent: Sent = { revision: 0, ledger: 0, shortages: 0, parts: new Map() };
  /** Logged commands after the restored save, and whether to apply them again. They stay stored until play diverges. */
  #future: readonly LoggedCommand<Command>[] = [];
  #replaying = false;
  /** The latest save of the game being replayed. Up to there a replay makes nothing that is not already saved. */
  #savedUpTo = 0;
  /** The number the next fork takes, so it can be named at once (Phase 6 Tasks 3 and 9). */
  #nextBranch = 2;
  /** Jobs the UI has canceled and that have not yet stopped. */
  readonly #canceled = new Set<number>();
  /** Set while a save from other rules is open (Phase 6 Task 8). */
  #readOnly: { readonly rulesVersion: string; readonly branchId: string; readonly slot: number } | null = null;

  readonly #file: SaveFile;
  /** Storage work runs one step at a time, in order, while the clock keeps going. */
  #storage: Promise<void> = Promise.resolve();
  /** Commands already stored. Only storage steps read or change it. */
  #stored = 0;
  /** Off after a failed write, until a manual checkpoint or another game (TDD section 10). */
  #saving = true;
  /**
   * The revision of the state last saved or opened. The UI's copy of the revision can lag this one, so the worker is
   * what keeps a checkpoint of unchanged state from pushing out an older save. A failed write forgets it.
   */
  #savedRevision = -1;
  /** Requests that arrived while a save was loading. */
  #waiting: { readonly request: Request; readonly now: number }[] | null = null;

  constructor(reply: (response: Response) => void, shelf: Shelf) {
    this.#reply = reply;
    this.#file = new SaveFile(shelf);
  }

  /** Resolves when everything asked of storage so far is done. */
  async settled(): Promise<void> {
    await this.#storage;
  }

  get world(): World | null {
    return this.#world;
  }

  /** Every command with the tick it was applied at, refused ones included. */
  get log(): readonly LoggedCommand<Command>[] {
    return this.#log;
  }

  receive(data: unknown, now: number): void {
    let request: Request;
    try {
      request = parseRequest(data);
    } catch (error) {
      this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
      return;
    }
    if (this.#waiting) {
      this.#waiting.push({ request, now });
      return;
    }
    // Either of these can be a session's first request.
    if (request.type === 'Init' || request.type === 'Restore' || request.type === 'Import') this.#sessionId = request.sessionId;
    else if (request.sessionId !== this.#sessionId) return;
    this.#guard(() => { this.#handle(request, now); });
  }

  /** The tick the clock last held itself on for a water review, so playing on passes it. */
  #heldAt: number | null = null;

  /** Runs whatever ticks are due. */
  pump(now: number): void {
    const world = this.#world;
    if (!world || this.#failed || this.#waiting || this.#readOnly) return;
    this.#guard(() => {
      const due = this.#pacer.take(now);
      // Commands recorded at the restored tick wait for the clock, so the restored state can be seen as it was saved.
      if (due > 0) this.#replayDue(world);
      for (let ticks = due; ticks > 0; ticks -= 1) {
        // Phase 8 decision 4: held once on the boundary before the year closes; playing on from it runs the review.
        if (reviewDue(world) && this.#heldAt !== world.tick) {
          this.#heldAt = world.tick;
          this.#pacer.pause(now);
          this.#post({ type: 'Held', reason: 'water-review', tick: world.tick });
          break;
        }
        advance(world, citizenRules);
        if (world.tick % CHECKPOINT_TICKS === 0) this.#checkpoint(world);
        this.#replayDue(world);
      }
      this.#sendDelta(world);
    });
  }

  #handle(request: Request, now: number): void {
    if (request.type === 'Init') {
      const world = createVillage(request.seed, { rival: request.opening === 'rival', ...(request.founding ? { founding: request.founding } : {}) });
      if (request.opening === 'greybox') knownFromStart(world, GREYBOX_KNOWN);
      this.#open(world, [], []);
      this.#nextBranch = 2;
      this.#store(async () => {
        this.#saving = true;
        await this.#file.clear();
        this.#stored = 0;
      });
      this.#post({ type: 'Ready' });
      this.#sendFullState();
      // Without a save at the start, commands given before day 30 could not be replayed.
      this.#save(makeSave(world, 0));
      return;
    }
    if (request.type === 'Restore') {
      this.#restore(request.replay, request.tick, request.branchId, request.slot);
      return;
    }
    if (request.type === 'Import') {
      this.#import(request.text);
      return;
    }
    const world = this.#world;
    if (!world || this.#failed) return;
    if (this.#readOnly) {
      // Phase 6 Task 8: a save from other rules is looked at and compared, never played or saved under these.
      switch (request.type) {
        case 'Queue': this.#post({ type: 'Reject', seq: request.command.seq, tick: world.tick, reason: 'read-only' }); return;
        case 'SetSpeed': case 'Checkpoint': case 'Bookmark': return;
        default: break;
      }
    }
    switch (request.type) {
      case 'Queue': this.#apply(world, request.command); break;
      case 'SetSpeed': this.#pacer.setSpeed(request.speed, now); break;
      case 'Pause': this.#pacer.pause(now); break;
      case 'Checkpoint':
        this.#store(() => { this.#saving = true; });
        this.#checkpoint(world);
        break;
      case 'ListSaves': this.#listSaves(); break;
      case 'Compare': this.#compare(request.jobId, request.a, request.b, request.day); break;
      case 'CancelJob': this.#canceled.add(request.jobId); break;
      case 'Export':
        this.#storage = this.#storage
          .then(async () => {
            const file = await this.#file.exportSave(request.branchId === undefined || request.slot === undefined ? undefined : { branchId: request.branchId, slot: request.slot });
            this.#post({ type: 'Exported', ...file });
          })
          .catch((error: unknown) => { this.#post({ type: 'Fault', message: messageOf(error), fatal: false }); });
        break;
      case 'ContinueUnderRules': this.#continueUnderRules(request.branchId, request.slot); break;
      case 'DeleteSave': this.#deleteSave(request.branchId, request.slot); break;
      case 'Bookmark': this.#save(makeSave(world, this.#log.length, undefined, request.name.trim())); break;
      case 'RequestFullState': this.#sendFullState(); break;
    }
  }

  #listSaves(): void {
    this.#storage = this.#storage.then(async () => {
      // Storage that cannot be read holds nothing the player could open.
      const ticks = await this.#file.ticks().catch(() => []);
      const entries = await this.#file.catalog().catch(() => []);
      const branches = await this.#file.lineage().catch(() => ({ branches: [], current: 'main' }));
      this.#post({ type: 'Saves', ticks, entries, branches });
    });
  }

  /**
   * The comparison job. It reads two saves and never writes, and it waits a macrotask between steps, so a CancelJob
   * sent meanwhile is seen before the next one and the game keeps running (TDD section 10).
   */
  #compare(jobId: number, a: Place, b: Place, day?: number): void {
    const total = 4;
    const step = async (done: number): Promise<boolean> => {
      await new Promise((resolve) => { setTimeout(resolve, 0); });
      if (this.#canceled.has(jobId)) {
        this.#post({ type: 'Progress', jobId, done, total, canceled: true });
        return false;
      }
      this.#post({ type: 'Progress', jobId, done, total });
      return true;
    };
    void (async () => {
      try {
        const left = { ...a, ...(await this.#file.peek(a.branchId, a.slot)) };
        if (!await step(1)) return;
        const right = { ...b, ...(await this.#file.peek(b.branchId, b.slot)) };
        if (!await step(2)) return;
        const { branches } = await this.#file.lineage();
        const aligned = alignedDay(left.save, right.save, day);
        const fromDay = Math.min(startDay(partingTick(branches, left, right)), aligned);
        const seriesA = seriesFor(left, fromDay, aligned);
        if (!await step(3)) return;
        const seriesB = seriesFor(right, fromDay, aligned);
        if (!await step(4)) return;
        const lastA = seriesA.at(-1);
        const lastB = seriesB.at(-1);
        if (!lastA || !lastB) throw new Error('the two saves share no closed day');
        const delta = {
          food: lastB.food - lastA.food, water: lastB.water - lastA.water, timber: lastB.timber - lastA.timber,
          population: lastB.population - lastA.population, knowledge: lastB.knowledge - lastA.knowledge,
        };
        this.#post({
          type: 'Comparison',
          comparison: { jobId, fromDay, day: aligned, a: { place: a, series: seriesA }, b: { place: b, series: seriesB }, delta, changed: changedSettings(left, right, aligned) },
        });
      } catch (error) {
        this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
      } finally {
        this.#canceled.delete(jobId);
      }
    })();
  }

  /** Forks a save from other rules into a branch played under these, tagged with both versions (decision 4). */
  #continueUnderRules(branchId: string, slot: number): void {
    const waiting: { readonly request: Request; readonly now: number }[] = [];
    this.#waiting = waiting;
    this.#storage = this.#storage.then(async () => {
      const before = await this.#file.branch();
      try {
        const { save, commands, otherRules } = await this.#file.peek(branchId, slot);
        if (otherRules === null) throw new Error('this save was made with these rules already');
        this.#file.use(branchId);
        const { world } = await this.#file.fork(save, undefined, { rulesHash: currentRulesFor(save.snapshot), scenario: [`rules-from:${otherRules}`, `rules-to:${rulesLabel({ rulesVersion, contentHash: currentRulesFor(save.snapshot) })}`] });
        this.#nextBranch = await this.#file.nextBranch();
        this.#open(world, commands.slice(0, save.logCursor), [], false, 0);
        this.#stored = save.logCursor;
        this.#saving = true;
        this.#post({ type: 'Ready' });
        this.#sendFullState();
      } catch (error) {
        if (branchId !== before) this.#file.use(before);
        this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
      }
      this.#waiting = null;
      for (const { request, now } of waiting) this.receive(request, now);
    });
  }

  #deleteSave(branchId: string, slot: number): void {
    this.#storage = this.#storage.then(() => this.#file.remove(branchId, slot)).catch((error: unknown) => {
      this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
    });
    this.#listSaves();
  }

  /** Phase 6 Task 9: stores the file as a branch of its own, then opens it as Restore would. Nothing is replaced. */
  #import(text: string): void {
    const waiting: { readonly request: Request; readonly now: number }[] = [];
    this.#waiting = waiting;
    this.#storage = this.#storage.then(async () => {
      try {
        const id = await this.#file.importSave(text);
        await this.#openSaved(true, undefined, id);
      } catch (error) {
        this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
      }
      this.#waiting = null;
      for (const { request, now } of waiting) this.receive(request, now);
    });
  }

  #restore(replay: boolean, tick?: Tick, branchId?: string, slot?: number): void {
    const waiting: { readonly request: Request; readonly now: number }[] = [];
    this.#waiting = waiting;
    this.#storage = this.#storage.then(async () => {
      await this.#openSaved(replay, tick, branchId, slot);
      this.#waiting = null;
      for (const { request, now } of waiting) this.receive(request, now);
    });
  }

  /** Loads a save of a branch and opens it, paused; on a failure the game running, if any, is left as it was. */
  async #openSaved(replay: boolean, tick?: Tick, branchId?: string, slot?: number): Promise<void> {
    {
      const before = await this.#file.branch();
      try {
        if (branchId !== undefined) this.#file.use(branchId);
        const { save, commands, otherRules, slot: opened } = await this.#file.load(tick, slot);
        this.#nextBranch = await this.#file.nextBranch();
        if (otherRules !== null) {
          // Phase 6 Task 8: looked at as it was. Nothing is replayed under these rules, and nothing is saved.
          this.#open(save.snapshot, [], [], false, 0);
          this.#readOnly = { rulesVersion: otherRules, branchId: await this.#file.branch(), slot: opened };
          this.#post({ type: 'Ready', readOnly: this.#readOnly });
        } else {
          const [latest = save.tick] = await this.#file.ticks();
          this.#open(save.snapshot, commands.slice(0, save.logCursor), commands.slice(save.logCursor), replay, latest);
          this.#stored = commands.length;
          this.#saving = true;
          this.#post({ type: 'Ready' });
        }
        this.#sendFullState();
      } catch (error) {
        // The game that was running, if any, is untouched, and so is the branch in play.
        if (branchId !== undefined && branchId !== before) this.#file.use(before);
        this.#post({ type: 'Fault', message: messageOf(error), fatal: false });
      }
    }
  }

  #open(world: World, log: LoggedCommand<Command>[], future: readonly LoggedCommand<Command>[], replay = false, savedUpTo = 0): void {
    this.#readOnly = null;
    this.#world = world;
    this.#log = log;
    this.#future = future;
    this.#replaying = replay;
    this.#savedUpTo = savedUpTo;
    this.#savedRevision = world.revision;
    this.#failed = false;
    this.#pacer.reset();
  }

  /** The world always rests on a tick boundary here, so the command applies at once, paused or not (TDD section 02). */
  #apply(world: World, command: Command): void {
    const { tick } = world;
    if (this.#future.length > 0 || this.#savedUpTo > tick) this.#diverge(world);
    const outcome = applyCommand(world, command, citizenRules);
    this.#log.push({ tick, command });
    this.#save();
    // The change goes first, so the UI already holds it when the answer arrives.
    this.#sendDelta(world);
    const { seq } = command;
    if (!outcome.ok) this.#post({ type: 'Reject', seq, tick, reason: outcome.reason });
    else this.#post({ type: 'Ack', seq, tick, ...(outcome.queueId === undefined ? {} : { queueId: outcome.queueId }) });
  }

  #checkpoint(world: World): void {
    if (!this.#replaying && this.#future.length > 0) this.#diverge(world);
    const hash = stateHash(world);
    this.#sendDelta(world, hash);
    // Saving a replay's old ground again would push out the save it started from.
    if (this.#replaying && world.tick <= this.#savedUpTo) return;
    if (world.revision === this.#savedRevision) return;
    this.#savedRevision = world.revision;
    this.#save(makeSave(world, this.#log.length, hash));
  }

  /** Applies the logged commands recorded at this boundary. They are stored already, so only the log takes them. */
  #replayDue(world: World): void {
    if (!this.#replaying) return;
    for (let [next] = this.#future; next && next.tick <= world.tick; [next] = this.#future) {
      applyCommand(world, next.command, citizenRules);
      this.#log.push(next);
      this.#future = this.#future.slice(1);
    }
  }

  /**
   * Play has left the old log behind, so a new branch begins here (Phase 6 decision 1). The state as it stands is
   * saved as the fork point, the world moves to the new branch at once, and storage records the fork. The parent's
   * saves and log, including what followed this point, are kept as they were.
   */
  #diverge(world: World): void {
    this.#future = [];
    this.#savedUpTo = 0;
    const id = `b${this.#nextBranch}`;
    this.#nextBranch += 1;
    const point = makeSave(world, this.#log.length);
    (world as { branchId: string }).branchId = id;
    this.#savedRevision = world.revision;
    this.#store(async () => {
      await this.#file.fork(point, id);
      this.#stored = point.logCursor;
    });
  }

  /** Stores any new commands, and a save if one is given, in a single transaction. */
  #save(save?: Save): void {
    const log = this.#log;
    const upTo = log.length;
    this.#store(async () => {
      if (!this.#saving) return;
      await this.#file.write(this.#stored, log.slice(this.#stored, upTo), save);
      this.#stored = Math.max(this.#stored, upTo);
    });
  }

  /** On a failure the earlier saves stay, autosaving stops and the game goes on (TDD section 10). */
  #store(work: () => Promise<void> | void): void {
    this.#storage = this.#storage.then(work).catch((error: unknown) => {
      this.#saving = false;
      this.#savedRevision = -1;
      this.#post({ type: 'Fault', message: `${AUTOSAVE_STOPPED}: ${messageOf(error)}`, fatal: false });
    });
  }

  #sendDelta(world: World, hash?: string): void {
    const sent = this.#sent;
    if (world.revision === sent.revision && hash === undefined) return;
    const changed = deltaParts.flatMap((part) => {
      // An optional part a world does not have (the rival, in an island game) is never sent.
      if (world[part] === undefined) return [];
      const text = canonicalText(world[part]);
      if (sent.parts.get(part) === text) return [];
      sent.parts.set(part, text);
      return [[part, world[part]] as const];
    });
    this.#post({
      type: 'Delta',
      baseRevision: sent.revision,
      changes: Object.fromEntries(changed),
      appended: { ledger: world.ledger.slice(sent.ledger), shortages: world.shortages.slice(sent.shortages) },
      lag: this.#pacer.lag,
      ...(hash === undefined ? {} : { hash }),
    });
    this.#markSent(world);
  }

  #sendFullState(): void {
    const world = this.#world;
    if (!world) return;
    this.#post({ type: 'FullState', world, hash: stateHash(world) });
    this.#sent = {
      revision: 0, ledger: 0, shortages: 0, parts: new Map(deltaParts.map((part) => [part, world[part] === undefined ? '' : canonicalText(world[part])])),
    };
    this.#markSent(world);
  }

  #markSent(world: World): void {
    this.#sent.revision = world.revision;
    this.#sent.ledger = world.ledger.length;
    this.#sent.shortages = world.shortages.length;
  }

  /** An exception can leave the world half changed, so nothing more runs on it. */
  #guard(work: () => void): void {
    try {
      work();
    } catch (error) {
      this.#failed = true;
      this.#pacer.reset();
      this.#post({ type: 'Fault', message: messageOf(error), fatal: true });
    }
  }

  #post(content: ResponseContent): void {
    this.#reply({ ...content, sessionId: this.#sessionId, revision: this.#world?.revision ?? 0 });
  }
}

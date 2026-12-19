import { DAYS_PER_MONTH, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Command, LoggedCommand, World } from '@civilarium/contracts';
import { advance, applyCommand, canonicalText, createVillage, stateHash, villageRules } from '@civilarium/sim-core';
import { Pacer } from './pacer.ts';
import { parseRequest } from './parse.ts';
import type { Changes, Request, Response, ResponseContent } from './protocol.ts';

/** TDD section 10: a checkpoint every 30 days. */
const CHECKPOINT_TICKS = DAYS_PER_MONTH * TICKS_PER_DAY;

/** The parts of the world a delta sends whole when they change. Listed so that a new part cannot be forgotten. */
const deltaParts = Object.keys({
  tick: true, nextId: true, revision: true, lastSequence: true, accounts: true, buildings: true, queue: true,
  tileRevisions: true, edgeRevisions: true, edges: true, topologyVersion: true, residents: true, crew: true,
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
  /** The last checkpoint. Task 12 stores these in IndexedDB. */
  #saved: { readonly world: World; readonly commands: number } | null = null;

  constructor(reply: (response: Response) => void) {
    this.#reply = reply;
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
    if (request.type !== 'Init' && request.sessionId !== this.#sessionId) return;
    this.#guard(() => { this.#handle(request, now); });
  }

  /** Runs whatever ticks are due. */
  pump(now: number): void {
    const world = this.#world;
    if (!world || this.#failed) return;
    this.#guard(() => {
      for (let ticks = this.#pacer.take(now); ticks > 0; ticks -= 1) {
        advance(world, villageRules);
        if (world.tick % CHECKPOINT_TICKS === 0) this.#checkpoint(world);
      }
      this.#sendDelta(world);
    });
  }

  #handle(request: Request, now: number): void {
    if (request.type === 'Init') {
      this.#sessionId = request.sessionId;
      this.#saved = null;
      this.#open(createVillage(request.seed), []);
      this.#post({ type: 'Ready' });
      this.#sendFullState();
      return;
    }
    if (request.type === 'Restore') {
      if (!this.#saved) throw new Error('there is no checkpoint to restore');
      this.#open(structuredClone(this.#saved.world), this.#log.slice(0, this.#saved.commands));
      this.#sendFullState();
      return;
    }
    const world = this.#world;
    if (!world || this.#failed) return;
    switch (request.type) {
      case 'Queue': this.#apply(world, request.command); break;
      case 'SetSpeed': this.#pacer.setSpeed(request.speed, now); break;
      case 'Pause': this.#pacer.pause(now); break;
      case 'Checkpoint': this.#checkpoint(world); break;
      case 'RequestFullState': this.#sendFullState(); break;
    }
  }

  #open(world: World, log: LoggedCommand<Command>[]): void {
    this.#world = world;
    this.#log = log;
    this.#failed = false;
    this.#pacer.reset();
  }

  /** The world always rests on a tick boundary here, so the command applies at once, paused or not (TDD section 02). */
  #apply(world: World, command: Command): void {
    const { tick } = world;
    const outcome = applyCommand(world, command, villageRules);
    this.#log.push({ tick, command });
    // The change goes first, so the UI already holds it when the answer arrives.
    this.#sendDelta(world);
    const { seq } = command;
    if (!outcome.ok) this.#post({ type: 'Reject', seq, tick, reason: outcome.reason });
    else this.#post({ type: 'Ack', seq, tick, ...(outcome.queueId === undefined ? {} : { queueId: outcome.queueId }) });
  }

  #checkpoint(world: World): void {
    this.#saved = { world: structuredClone(world), commands: this.#log.length };
    this.#sendDelta(world, stateHash(world));
  }

  #sendDelta(world: World, hash?: string): void {
    const sent = this.#sent;
    if (world.revision === sent.revision && hash === undefined) return;
    const changed = deltaParts.flatMap((part) => {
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
      revision: 0, ledger: 0, shortages: 0, parts: new Map(deltaParts.map((part) => [part, canonicalText(world[part])])),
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

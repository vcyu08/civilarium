import type { Branch, Command, Founding, Tick, World } from '@civilarium/contracts';
import type { Speed } from './pacer.ts';
import type { Opening, Request, RequestContent, Response } from './protocol.ts';
import type { Comparison, Place } from './compare.ts';
import type { SaveEntry } from './shelf.ts';

/** What the UI fills in; the link adds the number and the tick. */
type Numbered = 'seq' | 'tick';
type Unnumbered<C> = C extends Command ? Omit<C, Numbered> : never;
export type CommandContent = Unnumbered<Command>;

/** The UI's side of the protocol: it keeps a read-only copy of the world and asks for a new one after a gap. */
export class SimLink {
  readonly #send: (request: Request) => void;
  readonly #sessionId: string;
  readonly #close: () => void;
  #world: World | null = null;
  #waiting = false;
  #lastSeq = 0;
  #lag = 0;
  #fault: string | null = null;
  #saves: readonly SaveEntry[] | null = null;
  #jobs = 0;
  #exported: { readonly fileName: string; readonly text: string } | null = null;
  #readOnly: { readonly rulesVersion: string; readonly branchId: string; readonly slot: number } | null = null;
  #progress: { readonly jobId: number; readonly done: number; readonly total: number; readonly canceled?: true } | null = null;
  #comparison: Comparison | null = null;
  #branches: { readonly branches: readonly Branch[]; readonly current: string } | null = null;

  constructor(send: (request: Request) => void, sessionId: string, close: () => void = () => undefined) {
    this.#send = send;
    this.#sessionId = sessionId;
    this.#close = close;
  }

  /** The latest copy. Each update makes a new object, so a changed reference means a changed world. */
  get world(): World | null { return this.#world; }
  /** Ticks the worker is behind the chosen speed. */
  get lag(): number { return this.#lag; }
  /** Why the simulation stopped, if it did. */
  get fault(): string | null { return this.#fault; }
  /** Every save, as the last Saves listed them. */
  get saves(): readonly SaveEntry[] | null { return this.#saves; }
  /** The last job's progress, and the last comparison finished. */
  get progress(): { readonly jobId: number; readonly done: number; readonly total: number; readonly canceled?: true } | null { return this.#progress; }
  get comparison(): Comparison | null { return this.#comparison; }
  /** The last file exported. */
  get exported(): { readonly fileName: string; readonly text: string } | null { return this.#exported; }
  /** Set while a save from other rules is open: look and compare only. */
  get readOnly(): { readonly rulesVersion: string; readonly branchId: string; readonly slot: number } | null { return this.#readOnly; }
  /** Every fork and the branch in play, as the last Saves listed them. */
  get branches(): { readonly branches: readonly Branch[]; readonly current: string } | null { return this.#branches; }

  init(seed: string, opening?: Opening, founding?: Founding): void {
    this.#post({ type: 'Init', seed, ...(opening ? { opening } : {}), ...(founding ? { founding } : {}) });
  }
  setSpeed(speed: Speed): void { this.#post({ type: 'SetSpeed', speed }); }
  pause(): void { this.#post({ type: 'Pause' }); }
  checkpoint(): void { this.#post({ type: 'Checkpoint' }); }
  restore({ tick, replay = false, branchId, slot }: { readonly tick?: Tick; readonly replay?: boolean; readonly branchId?: string; readonly slot?: number } = {}): void {
    this.#post({
      type: 'Restore', replay, ...(tick === undefined ? {} : { tick }), ...(branchId === undefined ? {} : { branchId }), ...(slot === undefined ? {} : { slot }),
    });
  }
  listSaves(): void { this.#post({ type: 'ListSaves' }); }
  bookmark(name: string): void { this.#post({ type: 'Bookmark', name }); }
  /** Starts a comparison and returns its job number. A new one replaces the last result. */
  compare(a: Place, b: Place, day?: number): number {
    this.#jobs += 1;
    this.#comparison = null;
    this.#progress = null;
    this.#post({ type: 'Compare', jobId: this.#jobs, a, b, ...(day === undefined ? {} : { day }) });
    return this.#jobs;
  }
  cancelJob(jobId: number): void { this.#post({ type: 'CancelJob', jobId }); }
  exportSave(place?: Place): void { this.#post({ type: 'Export', ...place }); }
  importSave(text: string): void { this.#post({ type: 'Import', text }); }
  continueUnderRules({ branchId, slot }: Place): void { this.#post({ type: 'ContinueUnderRules', branchId, slot }); }
  deleteSave(branchId: string, slot: number): void { this.#post({ type: 'DeleteSave', branchId, slot }); }
  close(): void { this.#close(); }

  /** Sends a command and returns its number, which the Ack or Reject repeats. */
  queue(content: CommandContent): number {
    if (!this.#world) throw new Error('the simulation is not ready');
    // Numbers only rise, even after a restore, so no command is taken for a resend.
    this.#lastSeq = Math.max(this.#lastSeq, this.#world.lastSequence) + 1;
    this.#post({ type: 'Queue', command: { ...content, seq: this.#lastSeq, tick: this.#world.tick } });
    return this.#lastSeq;
  }

  receive(response: Response): void {
    if (response.sessionId !== this.#sessionId) return;
    if (response.type === 'FullState') {
      this.#world = response.world;
      this.#waiting = false;
      this.#fault = null;
    } else if (response.type === 'Exported') {
      this.#exported = { fileName: response.fileName, text: response.text };
    } else if (response.type === 'Ready') {
      this.#readOnly = response.readOnly ?? null;
    } else if (response.type === 'Progress') {
      if (response.jobId === this.#jobs) this.#progress = { jobId: response.jobId, done: response.done, total: response.total, ...(response.canceled ? { canceled: true as const } : {}) };
    } else if (response.type === 'Comparison') {
      if (response.comparison.jobId === this.#jobs) this.#comparison = response.comparison;
    } else if (response.type === 'Saves') {
      this.#saves = response.entries;
      this.#branches = response.branches;
    } else if (response.type === 'Fault' && response.fatal) {
      this.#fault = response.message;
    } else if (response.type === 'Delta') {
      const world = this.#world;
      if (!world || this.#waiting) return;
      // TDD section 10: a delta fits only the revision it was made from.
      if (response.baseRevision !== world.revision) {
        this.#waiting = true;
        this.#post({ type: 'RequestFullState' });
        return;
      }
      const { changes, appended, lag } = response;
      this.#lag = lag;
      this.#world = {
        ...world,
        ...changes,
        ledger: appended.ledger.length === 0 ? world.ledger : [...world.ledger, ...appended.ledger],
        shortages: appended.shortages.length === 0 ? world.shortages : [...world.shortages, ...appended.shortages],
      };
    }
  }

  #post(content: RequestContent): void {
    this.#send({ ...content, sessionId: this.#sessionId, revision: this.#world?.revision ?? 0 });
  }
}

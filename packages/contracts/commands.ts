import type { Commodity } from './ledger.ts';
import type { Tick } from './time.ts';

/** Commands are numbered by the client. The specific commands arrive in Task 8. */
export interface Sequenced {
  readonly seq: number;
}

/** A command with the tick it was actually applied at. Replay uses this tick and never the client's. */
export interface LoggedCommand<C extends Sequenced> {
  readonly tick: Tick;
  readonly command: C;
}

/** Why a command was refused. The engine adds its own reasons to those of the rules. */
export type CommandOutcome<Reason extends string = string> =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: Reason | 'stale-sequence' | `insufficient-${Commodity}` };

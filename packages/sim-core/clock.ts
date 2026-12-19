import { dayOfTick, DAYS_PER_MONTH, safeInteger, tick, TICKS_PER_DAY } from '@civilarium/contracts';
import type {
  CommandOutcome, LoggedCommand, ProjectId, Sequenced, Tick, Transaction, World, WorldView,
} from '@civilarium/contracts';
import { post } from './ledger.ts';

/**
 * What a command would do. Without transfers nothing is posted. `commit` makes any other change, and runs only
 * once the transaction has posted.
 * It returns the ID of the project it queued, if any.
 */
export type Plan<Reason extends string> =
  | { readonly ok: false; readonly reason: Reason }
  | (Transaction & { readonly ok: true; readonly commit?: (world: World) => ProjectId | undefined });

type Stage = (world: World) => void;

/** The systems the clock drives, by the stages of TDD section 03. */
export interface Rules<C extends Sequenced, Reason extends string = string> {
  /** Validates a command against the current world. It gets a read-only view, so a refusal cannot spend. */
  readonly plan: (world: WorldView, command: C) => Plan<Reason>;
  readonly dawn?: Stage;
  readonly everyTick?: Stage;
  readonly dayClose?: Stage;
  readonly afterSettlement?: Stage;
  readonly monthClose?: Stage;
}

/**
 * Applies a command at the boundary the world now sits on. This also works while the game is paused;
 * the caller logs `world.tick`, and replay reaches the same state from that tick.
 */
export function applyCommand<C extends Sequenced, R extends string>(world: World, command: C, rules: Rules<C, R>): CommandOutcome<R> {
  const seq = safeInteger(command.seq, 'command sequence', 1);
  if (seq <= world.lastSequence) return { ok: false, reason: 'stale-sequence' };
  const plan = rules.plan(world, command);
  // A refusal still uses up its number, so a resend is never mistaken for a new command.
  world.lastSequence = seq;
  world.revision += 1;
  if (!plan.ok) return { ok: false, reason: plan.reason };
  if (plan.transfers.length > 0) {
    const posted = post(world, plan);
    if (!posted.ok) return { ok: false, reason: `insufficient-${posted.commodity}` };
  }
  const queueId = plan.commit?.(world);
  return queueId === undefined ? { ok: true } : { ok: true, queueId };
}

/** Runs one quarter-day tick. Month-close work follows settlement on the month's last tick. */
export function advance<C extends Sequenced, R extends string>(world: World, rules: Rules<C, R>): void {
  const quarter = world.tick % TICKS_PER_DAY;
  if (quarter === 0) rules.dawn?.(world);
  rules.everyTick?.(world);
  if (quarter === TICKS_PER_DAY - 1) {
    rules.dayClose?.(world);
    rules.afterSettlement?.(world);
    if (dayOfTick(world.tick) % DAYS_PER_MONTH === 0) rules.monthClose?.(world);
  }
  world.tick = tick(world.tick + 1);
  world.revision += 1;
}

export type HandledCommand<C extends Sequenced, R extends string> = LoggedCommand<C> & { readonly outcome: CommandOutcome<R> };

/**
 * Runs to the boundary of tick `until`, applying each logged command at its recorded tick, in sequence order.
 * Used by headless runs and replay. Commands recorded at `until` itself are applied before it returns.
 */
export function runUntil<C extends Sequenced, R extends string>(
  world: World, log: readonly LoggedCommand<C>[], until: Tick, rules: Rules<C, R>,
): HandledCommand<C, R>[] {
  if (until < world.tick) throw new RangeError(`cannot run back from tick ${world.tick} to ${until}`);
  for (const entry of log) {
    if (entry.tick < world.tick || entry.tick > until) {
      throw new RangeError(`command ${entry.command.seq} at tick ${entry.tick} is outside ${world.tick} to ${until}`);
    }
  }
  const queue = [...log].sort((a, b) => a.tick - b.tick || a.command.seq - b.command.seq);
  const handled: HandledCommand<C, R>[] = [];
  let next = 0;
  for (;;) {
    for (let entry = queue[next]; entry?.tick === world.tick; entry = queue[next]) {
      handled.push({ ...entry, outcome: applyCommand(world, entry.command, rules) });
      next += 1;
    }
    if (world.tick === until) return handled;
    advance(world, rules);
  }
}

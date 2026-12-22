import { dayOfTick, firstTickOfDay, gameDay, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Branch, Command, LoggedCommand, Tick } from '@civilarium/contracts';
import { canonicalText, dailySeries } from '@civilarium/sim-core';
import type { DayPoint } from '@civilarium/sim-core';
import { MAIN } from './shelf.ts';
import type { Save } from './shelf.ts';

// Phase 6 Task 5 (decision 3, GDD "Compare two futures" step 4): two saves aligned at a day both reached.

export interface Place { readonly branchId: string; readonly slot: number }

export interface Comparison {
  readonly jobId: number;
  /** The series start where the two branches part, and end at the aligned day. */
  readonly fromDay: number;
  readonly day: number;
  readonly a: { readonly place: Place; readonly series: readonly DayPoint[] };
  readonly b: { readonly place: Place; readonly series: readonly DayPoint[] };
  /** B minus A at the aligned day. */
  readonly delta: Omit<DayPoint, 'day'>;
  /** Every command either branch gave after their logs part, up to the aligned day: changed settings. */
  readonly changed: readonly { readonly branchId: string; readonly tick: Tick; readonly command: Command }[];
}

export interface Opened { readonly save: Save; readonly commands: readonly LoggedCommand<Command>[] }

const ancestry = (branches: readonly Branch[], id: string): string[] => {
  const record = branches.find((b) => b.id === id);
  return record?.parentId == null ? [id] : [id, ...ancestry(branches, record.parentId)];
};

/** The tick where the two branches part: the earlier of the forks that lead to each from their common ancestor. */
export function partingTick(branches: readonly Branch[], a: Opened & Place, b: Opened & Place): Tick {
  const pathA = ancestry(branches, a.branchId);
  const pathB = ancestry(branches, b.branchId);
  const common = pathA.find((id) => pathB.includes(id)) ?? MAIN;
  const forkInto = (path: readonly string[]): Tick | null => {
    const child = path[path.indexOf(common) - 1];
    return child === undefined ? null : branches.find((x) => x.id === child)?.forkTick ?? null;
  };
  const forks = [forkInto(pathA), forkInto(pathB)].filter((t): t is Tick => t !== null);
  // Two saves of one line part where the earlier one was made.
  return forks.length > 0 ? (Math.min(...forks) as Tick) : (Math.min(a.save.tick, b.save.tick) as Tick);
}

/** The day asked for, capped at the last day both saves have closed; that day itself when none is asked for. */
export const alignedDay = (a: Save, b: Save, day?: number): number => {
  const both = Math.min(Math.floor(a.tick / TICKS_PER_DAY), Math.floor(b.tick / TICKS_PER_DAY));
  return day === undefined ? both : Math.min(day, both);
};

export function changedSettings(a: Opened & Place, b: Opened & Place, day: number): Comparison['changed'] {
  const end = firstTickOfDay(gameDay(day + 1));
  let shared = 0;
  while (shared < a.commands.length && shared < b.commands.length && canonicalText(a.commands[shared]) === canonicalText(b.commands[shared])) shared += 1;
  const after = (side: Opened & Place) => side.commands.slice(shared).filter((c) => c.tick < end).map(({ tick, command }) => ({ branchId: side.branchId, tick, command }));
  return [...after(a), ...after(b)];
}

export const seriesFor = (side: Opened, fromDay: number, day: number): DayPoint[] => dailySeries(side.save.snapshot, fromDay, day);

export const startDay = (tick: Tick): number => dayOfTick(tick);

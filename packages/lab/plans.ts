import { dayOfTick, firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Command, LoggedCommand, ResearchId, Tick, World } from '@civilarium/contracts';
import { canonicalText, runUntil, stateHash } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { OPENINGS, Player } from './script-player.ts';
import type { Script } from './script-player.ts';

// Phase 7 Task 2 (decision 2, TDD M11): "Future decisions follow a named policy script." Step 1: "Hash scenario
// settings and policy scripts."

export type PlanName = 'hold-course' | 'farm-first' | 'dock-first' | 'school-first' | 'as-branch';

/** A plan plays a world forward to `until` and returns every command it issued, each at a tick boundary. */
export interface Plan {
  readonly name: PlanName;
  /** The hash of everything the plan does, so two forecasts with equal hashes followed the same plan. */
  readonly hash: string;
  readonly play: (world: World, until: Tick) => LoggedCommand<Command>[];
}

/** The balance sweep's three scripts (TDD section 11): school first is Phase 3's writing opening, dock first its dock. */
export const SCRIPT_PLANS = {
  'farm-first': { research: ['tools', 'writing', 'pottery'], builds: ['farm', 'school', 'granary'] },
  'dock-first': OPENINGS.dock,
  'school-first': OPENINGS.writing,
} as const satisfies Record<string, Script>;
/** The same research after every script's own, so that Antiquity can open: three Settlement discoveries. */
export const THEN: readonly ResearchId[] = ['currency', 'roads', 'forestry'];

const hashOf = (content: unknown): string => stateHash(JSON.parse(canonicalText(content)));

/** No new commands: the policies in force stay. */
export const holdCourse: Plan = {
  name: 'hold-course',
  hash: hashOf({ plan: 'hold-course' }),
  play: (world, until) => { runUntil(world, [], until, citizenRules); return []; },
};

/**
 * A sweep script from the save onward. The player decides at each dawn, as in the sweep; a save made mid-day waits for
 * the next one. It starts its list afresh, so "farm first" from a save builds a farm even where one stands.
 */
export function scripted(name: keyof typeof SCRIPT_PLANS): Plan {
  const script = SCRIPT_PLANS[name];
  return {
    name,
    hash: hashOf({ plan: name, research: script.research, builds: script.builds, then: THEN }),
    play: (world, until) => {
      const issued: LoggedCommand<Command>[] = [];
      const player = new Player(script, THEN, (entry) => { issued.push(entry); });
      while (world.tick < until) {
        const day = dayOfTick(world.tick);
        if (world.tick === firstTickOfDay(gameDay(day))) player.act(world);
        runUntil(world, [], Math.min(firstTickOfDay(gameDay(day + 1)), until) as Tick, citizenRules);
      }
      return issued;
    },
  };
}

/** The branch's own commands after the save, then holding course. Its hash covers every command. */
export function asBranch(commands: readonly LoggedCommand<Command>[]): Plan {
  return {
    name: 'as-branch',
    hash: hashOf({ plan: 'as-branch', commands }),
    play: (world, until) => {
      const due = commands.filter((entry) => entry.tick >= world.tick && entry.tick <= until);
      runUntil(world, due, until, citizenRules);
      return [...due];
    },
  };
}

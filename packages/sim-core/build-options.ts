import { CREW_SIZE, edgeWorks, facilities, recipeOf } from '@civilarium/content';
import type { Facility } from '@civilarium/content';
import { dayOfTick, milliunits } from '@civilarium/contracts';
import type { BuildableType, Command, CommandOutcome, CommandRefusal, Good, Milliunits, TileId, WorldView } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import { nearestHomes, workMinutes } from './commute.ts';
import { balance } from './ledger.ts';
import { bonusAt, recipeIn } from './discoveries.ts';
import { isDiscovered } from './known.ts';
import { dailyOutput, LABOR_PER_MINUTE } from './production.ts';
import { planCommand } from './projects.ts';
import { idleAdults } from './people.ts';

export interface BuildOption {
  readonly type: BuildableType | 'path' | 'bridge';
  readonly wood: Milliunits;
  readonly stone: Milliunits;
  /** With the full crew. */
  readonly days: number;
  readonly jobs: number;
  /** The research it still waits for, or null once discovered. */
  readonly technology: string | null;
  /** What the hall is short of. Empty when it can be afforded. */
  readonly missing: readonly { readonly commodity: 'wood' | 'stone'; readonly quantity: Milliunits }[];
}

/** Everything the build tray offers, in the GDD's order after paths and bridges. */
export function buildOptions(world: WorldView): BuildOption[] {
  const option = (type: BuildOption['type'], { wood, stone, crewDays, technology }: Facility): BuildOption => ({
    type, wood, stone, days: crewDays / CREW_SIZE,
    jobs: type === 'path' || type === 'bridge' ? 0 : recipeOf(type)?.jobs ?? 0,
    technology: technology === undefined || isDiscovered(world, technology) ? null : technology,
    missing: ([['wood', wood], ['stone', stone]] as const).flatMap(([commodity, cost]) => {
      const short = cost - balance(world, HALL, commodity);
      return short > 0 ? [{ commodity, quantity: milliunits(short) }] : [];
    }),
  });
  return [
    option('path', edgeWorks.path), option('bridge', edgeWorks.bridge),
    ...(Object.keys(facilities) as BuildableType[]).map((type) => option(type, facilities[type])),
  ];
}

export type Judgement = Extract<CommandOutcome<CommandRefusal>, { ok: false }> | { readonly ok: true };

/** The answer the engine would give a command now, so a preview never promises what the worker then refuses. */
export function judge(world: WorldView, command: Command): Judgement {
  if (command.seq <= world.lastSequence) return { ok: false, reason: 'stale-sequence' };
  const plan = planCommand(world, command);
  if (!plan.ok) return plan;
  const short = plan.transfers.find((t) => t.source === HALL && balance(world, HALL, t.commodity) < t.quantity);
  return short ? { ok: false, reason: `insufficient-${short.commodity}` } : { ok: true };
}

export interface Forecast {
  readonly commodity: Good;
  /** A day's output with every job filled, in today's season. */
  readonly quantity: Milliunits;
  readonly jobs: number;
  /** Adults free to take those jobs now. */
  readonly idle: number;
  /** One way, from the nearest house. */
  readonly walkMinutes: number;
}

/** Staffed yield, labor cost and walking time (GDD section 02). Null where nobody works or no path leads. */
export function forecast(world: WorldView, type: BuildableType, tileId: TileId): Forecast | null {
  const recipe = recipeOf(type);
  const home = nearestHomes(world, tileId)[0];
  if (!recipe || !home) return null;
  // An estimate for staff of average skill at full ramp (M14), each walking from the nearest house.
  const labor = recipe.jobs * workMinutes(2 * home.minutes) * LABOR_PER_MINUTE;
  const { quantity } = dailyOutput(recipeIn(world, recipe), recipe.jobs, dayOfTick(world.tick), 0, labor, bonusAt(world, type, recipe, tileId));
  return { commodity: recipe.commodity, quantity, jobs: recipe.jobs, idle: idleAdults(world).length, walkMinutes: home.minutes };
}

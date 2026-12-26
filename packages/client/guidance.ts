import { dayOfTick } from '@civilarium/contracts';
import type { WorldView } from '@civilarium/contracts';
import { DRY_SEASON, dryOutlook, isDrySeason } from '@civilarium/runtime/messages';

// Civilarium 1.1 Task 5 (decision 5): GDD section 02's guided opening. Five prompts follow its timeline, one at a time,
// each to be dismissed; "Hide guidance" in Settings turns them all off.

export type GuideId = 'farm' | 'second' | 'research' | 'dry' | 'era';

/** The wording the designer approved as it stood (2026-12-26). */
export const GUIDES: readonly { readonly id: GuideId; readonly text: string }[] = [
  { id: 'farm', text: 'Start here: select the farm, then open Elara’s card from it and follow her. Pin her to keep her in view as the days pass.' },
  { id: 'second', text: 'Food is the first limit. Choose a second farm or a dock in the tray below: its preview shows the food it would make, the jobs it needs and the walk. Until work starts, cancelling refunds it all.' },
  { id: 'research', text: 'Choose a research project in Research, and set a food reserve in Treasury so the market keeps some food back.' },
  { id: 'dry', text: 'The dry season is coming: for 90 days farms yield 40% less. Store food, add a dock, or ration food in Treasury. Food shows how long the stores will last.' },
  { id: 'era', text: 'To win, open Antiquity with three Settlement discoveries, then hold one goal for 360 days. Goals, in the top strip, counts the days.' },
];

/** What one island remembers of its guidance: whether a citizen card has been opened, and the prompts put aside. */
export interface GuideMemory {
  readonly met: boolean;
  readonly dismissed: readonly GuideId[];
}

const IDS = new Set<string>(GUIDES.map((g) => g.id));
const isGuideId = (value: unknown): value is GuideId => typeof value === 'string' && IDS.has(value);

export function parseGuideMemory(text: string | null): GuideMemory {
  const fresh: GuideMemory = { met: false, dismissed: [] };
  if (text === null) return fresh;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return fresh; }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fresh;
  const { met, dismissed } = value as Record<string, unknown>;
  return { met: met === true, dismissed: Array.isArray(dismissed) ? dismissed.filter(isGuideId) : [] };
}

const planned = (world: WorldView, type: 'farm' | 'dock'): number =>
  world.buildings.filter((b) => b.type === type).length + world.queue.filter((p) => p.type === type).length;

/** Whether each prompt's step is done. The dry season's is done once the first one is over. */
const done: Readonly<Record<GuideId, (world: WorldView, memory: GuideMemory) => boolean>> = {
  farm: (_, memory) => memory.met,
  second: (world) => planned(world, 'farm') >= 2 || planned(world, 'dock') >= 1,
  research: (world) => world.research !== null || world.discoveries.length > 0,
  dry: (world) => dayOfTick(world.tick) > DRY_SEASON.lastDay,
  era: (world) => world.victory.won !== null,
};

/** The dry season's prompt waits for its warning; the others are ready as soon as the one before is done. */
const ready = (id: GuideId, world: WorldView): boolean => id !== 'dry' || dryOutlook(world) !== null || isDrySeason(world);

/** The prompt to show now, or none: the first not done and not put aside, once it is ready. */
export function guideFor(world: WorldView, memory: GuideMemory): GuideId | null {
  const next = GUIDES.find((g) => !memory.dismissed.includes(g.id) && !done[g.id](world, memory));
  return next && ready(next.id, world) ? next.id : null;
}

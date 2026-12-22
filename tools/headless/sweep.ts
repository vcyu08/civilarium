import { dayOfTick } from '@civilarium/contracts';
import type { ResearchId, TileId, World } from '@civilarium/contracts';
import { DEMOGRAPHY, MARKET, recipes } from '@civilarium/content';
import { eraOpen, HALL, idleAdults, livingCitizens, population, routeBetween } from '@civilarium/sim-core';
import { OPENINGS, playScript } from './openings.ts';
import type { Script } from './openings.ts';

// Phase 5 Task 11, TDD section 11 "Balance experiments": three scripts over 100 seeds, with growth, dry-season loss and
// price response swept one at a time. Reported, not tuned: nothing in content changes without the designer's approval.

/** The TDD's three scripts. School first is Phase 3's writing opening; dock first is its dock opening. */
export const SCRIPTS = {
  farm: { research: ['tools', 'writing', 'pottery'], builds: ['farm', 'school', 'granary'] },
  dock: OPENINGS.dock,
  school: OPENINGS.writing,
} as const satisfies Record<string, Script>;
export type ScriptName = keyof typeof SCRIPTS;
export const SCRIPT_NAMES = Object.keys(SCRIPTS) as ScriptName[];

/** The same research after every script's own, so that Antiquity can open: three Settlement discoveries. */
export const THEN: readonly ResearchId[] = ['currency', 'roads', 'forestry'];
export const DAYS = 720;

/** One variable away from the defaults, or none. Drought loss is the farm's dry-season loss (yield 1 − loss). */
export type Variant =
  | { readonly variable: 'none' }
  | { readonly variable: 'growth'; readonly value: number }
  | { readonly variable: 'droughtLoss'; readonly value: number }
  | { readonly variable: 'priceResponse'; readonly value: number };

export const DEFAULTS = { growth: DEMOGRAPHY.growthRate, droughtLoss: 1 - (recipes.farm.dryYield ?? 1000) / 1000, priceResponse: MARKET.lambda } as const;
export const VARIANTS: readonly Variant[] = [
  { variable: 'none' },
  ...[0.02, 0.06].map((value) => ({ variable: 'growth', value }) as const),
  ...[0.2, 0.6].map((value) => ({ variable: 'droughtLoss', value }) as const),
  ...[0.04, 0.24].map((value) => ({ variable: 'priceResponse', value }) as const),
];
export const variantName = (v: Variant): string => (v.variable === 'none' ? 'defaults' : `${v.variable} ${v.value}`);

/** The three variables as the simulation reads them now: growth, price response and the farm's dry-season yield. */
export const liveValues = (): [number, number, number | undefined] => [DEMOGRAPHY.growthRate, MARKET.lambda, recipes.farm.dryYield];

/** Sets one variable in memory for the length of `run`, then puts the default back. Content on disk is untouched. */
function withVariant<T>(variant: Variant, run: () => T): T {
  const demography = DEMOGRAPHY as { growthRate: number };
  const market = MARKET as { lambda: number };
  const farm = recipes.farm as { dryYield?: number | undefined };
  const saved = { growth: demography.growthRate, lambda: market.lambda, dry: farm.dryYield };
  if (variant.variable === 'growth') demography.growthRate = variant.value;
  if (variant.variable === 'priceResponse') market.lambda = variant.value;
  if (variant.variable === 'droughtLoss') farm.dryYield = Math.round((1 - variant.value) * 1000);
  try {
    return run();
  } finally {
    demography.growthRate = saved.growth;
    market.lambda = saved.lambda;
    farm.dryYield = saved.dry;
  }
}

export interface SweepRun {
  readonly seed: string;
  readonly script: ScriptName;
  readonly variant: string;
  /** Anyone still living on the last day. */
  readonly survived: boolean;
  readonly residents: number;
  /** The first day Antiquity is open, or null. */
  readonly antiquityDay: number | null;
  /** Whole-run coverage, eaten over eaten and missed, in thousandths. */
  readonly food: number;
  readonly water: number;
  /** Dry-season food missed, days 361 to 450, in milliunits. */
  readonly dryMissed: number;
  /** Job and course choices per adult-year. */
  readonly choicesPerAdultYear: number;
  /** The share of adult-days spent with neither a job nor a course, in thousandths. */
  readonly idle: number;
  /** The most goods, in milliunits, carried over one edge in one day to the hall, and the day. */
  readonly busiestEdge: { readonly quantity: number; readonly day: number; readonly edge: string };
}

const coverage = (world: World, commodity: 'food' | 'water'): number => {
  const eaten = world.ledger.filter((e) => e.commodity === commodity && e.destination === 'external:consumed').reduce((s, e) => s + e.quantity, 0);
  const missed = world.shortages.filter((s) => s.commodity === commodity).reduce((s, e) => s + e.quantity, 0);
  return eaten + missed === 0 ? 1000 : Math.floor((eaten * 1000) / (eaten + missed));
};

/** Goods reaching the hall today from a building, laid along the route from the building's cell to the hall's. */
function edgeLoads(world: World, day: number, from: number): { loads: Map<string, number>; next: number } {
  const hall = world.buildings.find((b) => b.type === 'hall');
  const loads = new Map<string, number>();
  let i = from;
  for (; i < world.ledger.length; i += 1) {
    const e = world.ledger[i];
    if (!e || e.destination !== HALL || dayOfTick(e.tick) !== day) continue;
    const id = e.source.startsWith('store:building:') ? Number(e.source.slice('store:building:'.length))
      : e.causeId.startsWith('building:') ? Number(e.causeId.slice('building:'.length)) : null;
    const building = id === null ? undefined : world.buildings.find((b) => b.id === id);
    if (!building || !hall || building.tileId === hall.tileId) continue;
    const route = routeBetween(world, building.tileId as TileId, hall.tileId as TileId);
    if (!route) continue;
    for (let k = 1; k < route.tiles.length; k += 1) {
      const [a, b] = [route.tiles[k - 1] ?? 0, route.tiles[k] ?? 0].sort((x, y) => x - y);
      const key = `${a}-${b}`;
      loads.set(key, (loads.get(key) ?? 0) + e.quantity);
    }
  }
  return { loads, next: i };
}

export function sweepRun(seed: string, script: ScriptName, variant: Variant): SweepRun {
  return withVariant(variant, () => {
    let antiquityDay: number | null = null;
    let adultDays = 0;
    let idleDays = 0;
    let read = 0;
    let busiest = { quantity: 0, day: 0, edge: '' };
    const dusk = (world: World, day: number): void => {
      if (antiquityDay === null && eraOpen(world, 'antiquity')) antiquityDay = day;
      const today = dayOfTick(world.tick);
      adultDays += livingCitizens(world).filter((c) => c.workplaceId !== null || c.study !== null || idleAdults(world).some((a) => a.id === c.id)).length;
      idleDays += idleAdults(world).length;
      const { loads, next } = edgeLoads(world, today - 1, read);
      read = next;
      for (const [edge, quantity] of loads) if (quantity > busiest.quantity) busiest = { quantity, day: today - 1, edge };
    };
    const { world } = playScript(seed, SCRIPTS[script], [], { then: THEN, dusk }, DAYS);
    const choices = world.events.filter((e) => e.kind === 'job-change').length;
    return {
      seed, script, variant: variantName(variant),
      survived: population(world) > 0, residents: population(world), antiquityDay,
      food: coverage(world, 'food'), water: coverage(world, 'water'),
      dryMissed: world.shortages.filter((s) => s.commodity === 'food' && dayOfTick(s.tick) >= 361 && dayOfTick(s.tick) <= 450).reduce((s, e) => s + e.quantity, 0),
      choicesPerAdultYear: adultDays === 0 ? 0 : (choices * 360) / adultDays,
      idle: adultDays === 0 ? 0 : Math.floor((idleDays * 1000) / adultDays),
      busiestEdge: busiest,
    };
  });
}

/** The designer's ruling on the Phase 5 sweep (option A): differences no larger than these are ties at their step. */
export const TIES = { coverage: 10, residents: 1, antiquityDays: 30 } as const;

/**
 * Paired comparison on one seed under one variant (Phase 5 decision 10's reading): survival first, then the lower of
 * food and water coverage, then residents, then the earlier Antiquity. A near-equal step (TIES) passes to the next.
 */
export function beats(a: SweepRun, b: SweepRun): -1 | 0 | 1 {
  if (a.survived !== b.survived) return a.survived ? 1 : -1;
  const steps: [number, number, number][] = [
    [Math.min(a.food, a.water), Math.min(b.food, b.water), TIES.coverage],
    [a.residents, b.residents, TIES.residents],
    [-(a.antiquityDay ?? 100_000), -(b.antiquityDay ?? 100_000), TIES.antiquityDays],
  ];
  for (const [x, y, tie] of steps) if (Math.abs(x - y) > tie) return x > y ? 1 : -1;
  return 0;
}

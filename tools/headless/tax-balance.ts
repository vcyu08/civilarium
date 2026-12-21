import { dayOfTick, VICTORIES } from '@civilarium/contracts';
import type { Command, ResearchId, Victory, World } from '@civilarium/contracts';
import { applyCommand, distributionView, population, rollingCoverage, WAGE_POOL } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { playOpening } from './openings.ts';
import type { Opening } from './openings.ts';

// Phase 4 Task 11: each opening at income tax 0, 10% and 20% (Phase 4 plan, "Wealth, tax and the balance check").
// Reported, not tuned. Tax needs Currency, and 20% needs Ledgers, which none of the openings study. Ledgers is an
// Antiquity project, open only after three Settlement discoveries; so each opening goes on to Currency, then the two
// cheapest Settlement projects (Roads and Forestry, 35 points each), then Ledgers, the same list at every band so that
// only the tax differs. The band is asked for at every dawn until it is granted.

export type TaxBand = 0 | 10 | 20;
/** What every opening studies after its own list, at every band. */
export const THEN: readonly ResearchId[] = ['currency', 'roads', 'forestry', 'ledgers'];
export const TAX_BANDS: readonly TaxBand[] = [0, 10, 20];

export interface TaxReport {
  readonly seed: string;
  readonly opening: Opening;
  readonly tax: TaxBand;
  /** The day the band took effect, or null if it never did (0% is in force from day 1). */
  readonly taxFrom: number | null;
  /** Gross wages per paid worker-day over days 421 to 450, in hundredths of a coin; null if nobody was paid. */
  readonly wage: number | null;
  /** Wealth Gini on day 450, in thousandths; null with no wallets or no coins held. */
  readonly gini: number | null;
  /** Rolling 30-day coverage on day 450, in thousandths. */
  readonly food: number;
  readonly water: number;
  /** The longest run of days each victory's conditions were all held, and the victory won, if any. */
  readonly held: Readonly<Record<Victory, number>>;
  readonly won: Victory | null;
  readonly residents: number;
}

/** The last month: wages are the M10 shares out of the wage pool, counted per worker and day paid. */
function lateWage(world: World): number | null {
  const paid = world.ledger.filter((e) => e.source === WAGE_POOL && dayOfTick(e.tick) >= 421 && dayOfTick(e.tick) <= 450);
  return paid.length === 0 ? null : Math.floor(paid.reduce((s, e) => s + e.quantity, 0) / paid.length);
}

export function taxRun(seed: string, opening: Opening, tax: TaxBand): TaxReport {
  const held = Object.fromEntries(VICTORIES.map((v) => [v, 0])) as Record<Victory, number>;
  let taxFrom: number | null = tax === 0 ? 1 : null;
  const dawn = (world: World, day: number): void => {
    for (const v of VICTORIES) held[v] = Math.max(held[v], world.victory.streaks[v]);
    if (taxFrom === null && world.policy.incomeTaxPercent === tax) taxFrom = day;
    if (world.policy.incomeTaxPercent === tax || world.pendingPolicy.incomeTaxPercent === tax) return;
    applyCommand(world, { type: 'SetPolicy', policy: 'incomeTax', value: tax, seq: world.lastSequence + 1, tick: world.tick } as Command, citizenRules);
  };
  const { world } = playOpening(seed, opening, [], { then: THEN, dawn });
  for (const v of VICTORIES) held[v] = Math.max(held[v], world.victory.streaks[v]);
  const measure = distributionView(world).gini;
  return {
    seed, opening, tax, taxFrom, wage: lateWage(world),
    gini: typeof measure === 'string' ? null : measure,
    food: rollingCoverage(world, 'food'), water: rollingCoverage(world, 'water'),
    held, won: world.victory.won?.victory ?? null, residents: population(world),
  };
}

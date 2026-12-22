import { a01Island } from './a01-island.ts';
import { a02Drought } from './a02-drought.ts';
import { a03Labor } from './a03-labor.ts';
import { a04Trade } from './a04-trade.ts';
import { a05Mobility } from './a05-mobility.ts';
import { a06Terrain } from './a06-terrain.ts';
import { a07Replay } from './a07-replay.ts';
import { a08Forecast } from './a08-forecast.ts';
import { a08Rival } from './a08-rival.ts';
import { a09Ecology } from './a09-ecology.ts';
import { a10Recovery } from './a10-recovery.ts';
import { a11Money } from './a11-money.ts';
import { a12Saves } from './a12-saves.ts';
import { c1Campaign } from './c1-campaign.ts';
import { liabilities } from './liabilities.ts';
import { rv1Payoff } from './rv1-payoff.ts';
import { rv2Private } from './rv2-private.ts';

/**
 * A release fixture from TDD section 11, or a phase's exit audit. `run` throws or rejects when its required result is
 * not met.
 */
export interface Fixture {
  readonly id: string;
  readonly run: () => void | Promise<void>;
}

/** Fixtures join this list in the task that implements them. */
export const fixtures: readonly Fixture[] = [
  { id: 'A01', run: a01Island },
  { id: 'A02', run: a02Drought },
  { id: 'A03', run: a03Labor },
  { id: 'A04', run: () => { a04Trade(); } },
  { id: 'A04 no fee', run: () => { a04Trade(0); } },
  { id: 'A05', run: a05Mobility },
  { id: 'A06', run: a06Terrain },
  { id: 'A07', run: a07Replay },
  { id: 'A08', run: a08Forecast },
  { id: 'A08-rival', run: a08Rival },
  { id: 'A09', run: a09Ecology },
  { id: 'A10', run: async () => { await a10Recovery(); } },
  { id: 'A11', run: () => { a11Money(); } },
  { id: 'A11 20% tax', run: () => { a11Money(20); } },
  { id: 'A12', run: a12Saves },
  { id: 'Liabilities', run: liabilities },
  // Phase 8 decision 11: the rival fixtures.
  { id: 'RV1', run: rv1Payoff },
  { id: 'RV2', run: rv2Private },
  // Phase 9 Task 3: a two-settlement campaign.
  { id: 'C1', run: c1Campaign },
];

import { a01Island } from './a01-island.ts';
import { a02Drought } from './a02-drought.ts';
import { a06Terrain } from './a06-terrain.ts';

/** A release fixture from TDD section 11. `run` throws when its required result is not met. */
export interface Fixture {
  readonly id: string;
  readonly run: () => void;
}

/** Fixtures join this list in the task that implements them. */
export const fixtures: readonly Fixture[] = [
  { id: 'A01', run: a01Island },
  { id: 'A02', run: a02Drought },
  { id: 'A06', run: a06Terrain },
];

import { a01Island } from './a01-island.ts';

/** A release fixture from TDD section 11. `run` throws when its required result is not met. */
export interface Fixture {
  readonly id: string;
  readonly run: () => void;
}

/** Fixtures join this list in the task that implements them (A02 in Task 7, A06 in Task 10). */
export const fixtures: readonly Fixture[] = [
  { id: 'A01', run: a01Island },
];

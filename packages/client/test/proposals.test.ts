import { expect, test } from 'vitest';
import type { Proposal } from '@civilarium/contracts';
import { proposalText } from '../proposals.ts';

// Phase 4 Task 7: each event that fires now asks its question in the GDD's terms.

const proposal = (event: Proposal['event'], subjectIds: number[] = []): Proposal =>
  ({ id: 1, event, tick: 0, subjectIds, buildingId: null }) as unknown as Proposal;

test('the seven events that fire now each ask their own question', () => {
  const names = new Map([[7, 'Elara']]);
  const asked = (['housingPetition', 'skilledFamily', 'giftedStudent', 'tradingVisitor', 'hearing', 'feast', 'extraPlace'] as const)
    .map((event) => proposalText(proposal(event, [7]), (id) => names.get(id) ?? ''));
  expect(new Set(asked).size).toBe(7);
  expect(asked[2]).toBe('Elara is gifted and could finish their course 30 days early.');
  expect(asked[3]).toBe('A trading visitor offers 10 food for 5 coins from the treasury.');
});

import type { IslandEvent, Proposal } from '@civilarium/contracts';

// Phase 4 Task 7: what each fired event proposes, in the GDD section 05 wording, for the player to accept or decline.

const asks: Readonly<Partial<Record<IslandEvent, (name: string) => string>>> = {
  housingPetition: () => 'Every bed is taken, and the households ask for more houses.',
  skilledFamily: () => 'A skilled family of two trained farmers asks to settle.',
  giftedStudent: (name) => `${name} is gifted and could finish their course 30 days early.`,
  tradingVisitor: () => 'A trading visitor offers 10 food for 5 coins from the treasury.',
  hearing: () => 'Trust is low, and the people ask for a hearing.',
  feast: () => 'The stores hold a surplus. Hold a feast with 20 food?',
  extraPlace: () => 'A teacher offers one extra student place for 30 days.',
};

/** The question a proposal asks; `nameOf` names its first subject. */
export const proposalText = (proposal: Proposal, nameOf: (citizenId: number) => string): string =>
  (asks[proposal.event] ?? (() => 'Something happened that waits for your answer.'))(nameOf(proposal.subjectIds[0] ?? 0));

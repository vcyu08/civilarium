import type { WaterChoice, WorldView } from '@civilarium/contracts';
import { discountedReturn, publicView, STOCK_RULES } from '@civilarium/runtime/messages';
import { amount } from './words.ts';

// Phase 8 Task 7 (decision 8; TDD M07 "Expose both histories in treaty details"): the village upriver in words, for
// the rival panel. Every number is the world's own: the reviews, the trusts, the aquifer and the rival's searches.

export interface ReviewRow { readonly year: number; readonly mine: string; readonly theirs: string; readonly scores: string; readonly trust: string }
export interface RivalReport {
  readonly summary: readonly string[];
  readonly trust: string;
  readonly rows: readonly ReviewRow[];
  readonly returns: string;
  readonly searches: readonly string[];
}

const done = (choice: WaterChoice): string => (choice === 'conserve' ? 'Conserved' : 'Extracted');
const half = (thousandths: number): string => (thousandths / 1000).toFixed(2);
const third = (thousandths: number): string => (thousandths / 1000).toFixed(3);
const mean = (runs: readonly { readonly score: number }[]): number => Math.floor(runs.reduce((s, r) => s + r.score, 0) / Math.max(1, runs.length));

export function rivalReport(world: WorldView): RivalReport | null {
  const rival = world.rival;
  if (!rival) return null;
  const view = publicView(world);
  const { reviews } = rival;
  return {
    summary: [
      `${rival.state.people} ${rival.state.people === 1 ? 'person lives' : 'people live'} upriver. Their happiness is ${half(rival.state.happiness)}.`,
      `The shared aquifer holds ${amount(view.aquifer)} of ${amount(STOCK_RULES.aquifer.capacity)}.`,
    ],
    trust: `You trust them ${half(rival.trust.mine)}. They trust you ${half(rival.trust.theirs)}.`,
    rows: reviews.map((r) => ({ year: r.year, mine: done(r.mine), theirs: done(r.theirs), scores: `${r.scores[0]} and ${r.scores[1]}`, trust: `${half(r.trust.mine)} and ${half(r.trust.theirs)}` })),
    returns: reviews.length === 0 ? 'No water review has been held yet. The first is at the close of year 1.'
      : `Over ${reviews.length} ${reviews.length === 1 ? 'review' : 'reviews'}, discounted by 0.9 a year: ${half(discountedReturn(reviews.map((r) => r.scores[0])))} for you and ${half(discountedReturn(reviews.map((r) => r.scores[1])))} for them.`,
    searches: rival.searches.map((s) => {
      const [won, own] = [mean(s.heldOut.winner), mean(s.heldOut.incumbent)];
      return s.adopted
        ? `Year ${s.year}: they tested a new strategy on eight unseen years. It scored ${third(won)} against their own ${third(own)}, so they changed to it.`
        : `Year ${s.year}: they tested a new strategy on eight unseen years. It scored ${third(won)} against their own ${third(own)}, not enough to change, so they kept their own.`;
    }),
  };
}

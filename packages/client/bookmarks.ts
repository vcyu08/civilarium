import type { SaveCard } from '@civilarium/runtime/messages';
import { amount } from './words.ts';

// Phase 6 Task 2: the GDD's four facts for a bookmark (GDD "Compare two futures" step 1), as the saves panel shows them.

export function cardLines(card: SaveCard): string[] {
  const { food, water, wood, stone, fish, forest } = card.stocks;
  return [
    `Seed ${card.seed}, rules ${card.rules}`,
    `Stores: ${amount(food)} food, ${amount(water)} water, ${amount(wood)} wood, ${amount(stone)} stone`,
    `Fish ${amount(fish)}, forest ${amount(forest)}`,
    `${card.households} household${card.households === 1 ? '' : 's'}`,
  ];
}

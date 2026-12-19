import { coins, units } from '@civilarium/contracts';
import type { Good, Transfer } from '@civilarium/contracts';

/** GDD section 02: the stock the founders land with. */
export const startingStock: readonly Pick<Transfer, 'commodity' | 'quantity'>[] = [
  { commodity: 'food', quantity: units(500) },
  { commodity: 'water', quantity: units(160) },
  { commodity: 'wood', quantity: units(80) },
  { commodity: 'stone', quantity: units(40) },
  { commodity: 'coins', quantity: coins(200) },
];

/** GDD section 02: 20 founders, 14 adults and 6 children. */
export const founders = { adults: 14, children: 6 } as const;

/** GDD section 02: each person needs one food and one water a day. */
export const dailyNeed = { food: units(1), water: units(1) } as const;

/** GDD section 03: what the hall can store. */
export const hallCapacity: Readonly<Record<Good, ReturnType<typeof units>>> = {
  food: units(1200), water: units(480), wood: units(300), stone: units(300),
};

export const BEDS_PER_HOUSE = 6;

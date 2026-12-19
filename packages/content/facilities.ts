import { units } from '@civilarium/contracts';
import type { BuildableType, Milliunits } from '@civilarium/contracts';

export interface Facility {
  readonly wood: Milliunits;
  readonly stone: Milliunits;
  /** The research project that unlocks it. */
  readonly technology?: 'tools' | 'pottery' | 'writing' | 'currency' | 'sanitation';
}

const cost = (wood: number, stone: number) => ({ wood: units(wood), stone: units(stone) });

/** Construction costs and unlocks (GDD section 03). */
export const facilities: Readonly<Record<BuildableType, Facility>> = {
  house: cost(10, 2),
  farm: cost(12, 2),
  well: cost(4, 6),
  lumberCamp: cost(6, 0),
  quarry: cost(8, 0),
  dock: cost(16, 4),
  granary: { ...cost(18, 6), technology: 'pottery' },
  market: { ...cost(20, 8), technology: 'currency' },
  school: { ...cost(20, 10), technology: 'writing' },
  workshop: { ...cost(24, 12), technology: 'tools' },
  clinic: { ...cost(22, 14), technology: 'sanitation' },
};

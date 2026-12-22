import type { BuildingType } from '@civilarium/contracts';
import type { Judgement } from '@civilarium/runtime/messages';

export const buildingNames: Readonly<Record<BuildingType, string>> = {
  hall: 'Town hall', house: 'House', farm: 'Farm', well: 'Well', lumberCamp: 'Lumber camp', quarry: 'Quarry', dock: 'Dock',
  granary: 'Granary', market: 'Market', school: 'School', workshop: 'Workshop', clinic: 'Clinic',
};
export const workNames = { ...buildingNames, path: 'Path', bridge: 'Bridge' } as const;

const digits = new Intl.NumberFormat('en', { maximumFractionDigits: 3 });
/** Stored goods count in thousandths. Nothing is rounded away, so the number always matches the ledger. */
export const amount = (stored: number): string => digits.format(stored / 1000);

/** Coins are kept in hundredths. */
export const coinAmount = (hundredths: number): string => money.format(hundredths / 100);
const money = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const plural = (count: number, one: string, many = `${one}s`): string => `${digits.format(count)} ${count === 1 ? one : many}`;

type Refusal = Extract<Judgement, { ok: false }>['reason'] | 'read-only' | `insufficient-${string}`;

/** Each reason also says what to do about it, where something can be done. */
const refusals: Readonly<Partial<Record<string, string>>> = {
  'needs-technology': 'This needs research first.',
  'occupied': 'Something already stands or is planned here.',
  'no-path-access': 'No finished path leads here. Build one from the village first.',
  'path-exists': 'These cells are already joined, or soon will be.',
  'unknown-edge': 'A path joins two neighboring cells.',
  'stale-tile': 'This cell has just changed. Please check it and try again.',
  'stale-edge': 'This path has just changed. Please check it and try again.',
  'unknown-project': 'This work is already finished or cancelled.',
  'already-started': 'The crew has already started this.',
  'unknown-building': 'That building is no longer there.',
  'too-many-places': 'A building cannot offer more places than it has.',
  'unknown-research': 'There is no such project.',
  'already-discovered': 'This is already known.',
  'era-locked': 'This era opens after three discoveries in the one before it.',
  'needs-prerequisite': 'Study what this builds on first.',
  'unknown-policy': 'There is no such policy.',
  'bad-policy-value': 'Choose one of the settings shown.',
  'over-commitment': 'The treasury cannot cover that many grants. Raise funds or wait for the month to close.',
  'unknown-proposal': 'That offer is no longer open.',
  'protected': 'The town hall cannot be demolished.',
  'no-rival': 'Only a game with a village upriver has a water review.',
  'no-development': 'Only a game with a village upriver has zoning.',
  'cannot-accept': 'That cannot happen now: the beds, the coins or the person it needs are gone.',
  'unknown-household': 'That household is no longer here.',
  'no-market': 'Private sales need a market.',
  'bad-order': 'That sale does not add up.',
  'read-only': 'This save was made under other rules. Look and compare, or continue under these rules to play.',
};
/** GDD section 03. */
const terrain: Readonly<Partial<Record<BuildingType, string>>> = {
  house: 'Houses need hills, or grass away from the river.',
  farm: 'Farms need grass.',
  well: 'Wells need grass or hills away from the coast.',
  lumberCamp: 'Lumber camps need grass or hills next to a forest.',
  quarry: 'Quarries need grass or hills next to rock.',
  dock: 'Docks need grass or hills on the coast.',
};

export function refusalText(reason: Refusal, type?: BuildingType): string {
  if (reason === 'wrong-terrain') return (type && terrain[type]) ?? 'This cannot stand on this ground.';
  if (reason.startsWith('insufficient-')) return `The hall has too little ${reason.slice('insufficient-'.length)}.`;
  return refusals[reason] ?? 'That could not be done.';
}

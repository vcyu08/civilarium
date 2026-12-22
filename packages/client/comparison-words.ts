import type { Command } from '@civilarium/contracts';
import type { Comparison, DayPoint } from '@civilarium/runtime/messages';
import { whenText } from './save-tree.ts';
import { amount, buildingNames } from './words.ts';

// Phase 6 Task 5 (decision 3, GDD "Compare two futures" step 4): what the comparison shows, in words and lines.

type Measure = Exclude<keyof DayPoint, 'day'>;
export const MEASURES: readonly { readonly key: Measure; readonly name: string }[] = [
  { key: 'food', name: 'Food coverage' }, { key: 'water', name: 'Water coverage' }, { key: 'timber', name: 'Timber' },
  { key: 'population', name: 'Population' }, { key: 'knowledge', name: 'Knowledge' },
];

const tenths = new Intl.NumberFormat('en', { maximumFractionDigits: 1 });
const isCoverage = (key: Measure): boolean => key === 'food' || key === 'water';
/** Coverage is kept in thousandths, goods in milliunits, people as a count. */
export const valueText = (key: Measure, value: number): string =>
  isCoverage(key) ? `${tenths.format(value / 10)}%` : key === 'population' ? String(value) : amount(value);

const changeOf = (key: Measure, delta: number): string => {
  if (delta === 0) return 'no change';
  const sign = delta > 0 ? '+' : '−';
  const size = Math.abs(delta);
  return isCoverage(key) ? `${sign}${tenths.format(size / 10)} points` : `${sign}${key === 'population' ? size : amount(size)}`;
};

export function deltaRows(comparison: Comparison): { measure: string; a: string; b: string; change: string }[] {
  const lastA = comparison.a.series.at(-1);
  const lastB = comparison.b.series.at(-1);
  if (!lastA || !lastB) return [];
  return MEASURES.map(({ key, name }) => ({ measure: name, a: valueText(key, lastA[key]), b: valueText(key, lastB[key]), change: changeOf(key, comparison.delta[key]) }));
}

const commandText = (command: Command): string => {
  switch (command.type) {
    case 'PlaceBuilding': return `ordered a ${(buildingNames[command.recipe as keyof typeof buildingNames] ?? command.recipe).toLowerCase()}`;
    case 'PlacePath': return 'ordered a path';
    case 'CancelProject': return 'canceled a project';
    case 'MoveProject': return 'moved a project in the queue';
    case 'SetPlaces': return 'changed the places at a building';
    case 'SetResearch': return command.project === null ? 'stopped research' : `set research to ${command.project}`;
    case 'SetPolicy': return `set the ${command.policy} policy to ${command.value}`;
    case 'SellGoods': return `sold ${command.commodity}`;
    case 'AnswerEvent': return command.accept ? 'accepted an island event' : 'declined an island event';
    case 'Demolish': return 'demolished a building';
    case 'SetWaterChoice': return `chose to ${command.choice} at the next water review`;
    case 'ZoneCell': return command.zoned ? 'zoned a cell for houses' : 'cleared a cell\'s zoning';
    case 'AnswerDevelopment': return command.accept ? 'built a proposed house' : 'declined a proposed house';
  }
};

export const changeText = (entry: Comparison['changed'][number], branchName: (id: string) => string): string =>
  `${branchName(entry.branchId)}, ${whenText(entry.tick)}: ${commandText(entry.command)}`;

const round = (value: number): string => String(Math.round(value * 100) / 100);

/** Both branches' lines for one measure, scaled together into a box `width` by `height`, high values at the top. */
export function chartPoints(comparison: Comparison, key: Measure, width: number, height: number): { a: string; b: string } {
  const all = [...comparison.a.series, ...comparison.b.series];
  const low = Math.min(...all.map((p) => p[key]));
  const high = Math.max(...all.map((p) => p[key]));
  const span = comparison.day - comparison.fromDay || 1;
  const line = (series: readonly DayPoint[]) => series.map((p) =>
    `${round(((p.day - comparison.fromDay) / span) * width)},${round(high === low ? height / 2 : height - ((p[key] - low) / (high - low)) * height)}`).join(' ');
  return { a: line(comparison.a.series), b: line(comparison.b.series) };
}

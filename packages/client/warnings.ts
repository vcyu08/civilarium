import type { BuildingType, WorldView } from '@civilarium/contracts';
import { stockReport, vacancies } from '@civilarium/runtime/messages';
import { amount, buildingNames, plural } from './words.ts';

// Civilarium 1.1 Task 6 (GDD section 06, "A shortage warning in context"): why a staple ran short, from the ledger:
// the dry season's cut to the farm harvest, open jobs where it is made, and the need against yesterday's supply.

const MAKERS: Readonly<Record<'food' | 'water', readonly BuildingType[]>> = { food: ['farm', 'dock'], water: ['well'] };
/** The dry season leaves a farm 600 thousandths of its yield (content recipes, dryYield), so it cut 400 of every 600. */
const DRY_YIELD = 600;
const DRY_CUT = 1000 - DRY_YIELD;

export function shortageCause(world: WorldView, commodity: 'food' | 'water'): string {
  const report = stockReport(world, commodity);
  const made = report.lastDay?.made ?? [];
  const dry = made.filter((m) => m.dry).reduce((total, m) => total + m.quantity, 0);
  const lines: string[] = [];
  if (dry > 0) lines.push(`The dry season cut the farm harvest by ${amount(Math.floor((dry * DRY_CUT) / DRY_YIELD))} a day.`);
  for (const v of vacancies(world)) {
    if (MAKERS[commodity].includes(v.building.type)) lines.push(`The ${buildingNames[v.building.type].toLowerCase()} has ${plural(v.open, 'open job')}.`);
  }
  const supplied = made.reduce((total, m) => total + m.quantity, 0);
  lines.push(`The village needs ${amount(report.dailyNeed)} a day and made ${amount(supplied)} yesterday.`);
  return lines.join(' ');
}

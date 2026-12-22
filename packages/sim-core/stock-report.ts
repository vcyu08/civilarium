import { dailyNeed, drySeason, recipeOf } from '@civilarium/content';
import { capacityOf, recipeIn } from './discoveries.ts';

/** The farm's dry-season share, as research has left it. */
const dryYieldOf = (world: WorldView): number | undefined => { const farm = recipeOf('farm'); return farm ? recipeIn(world, farm).dryYield : undefined; };
import { dayOfTick, milliunits, multiply, TICKS_PER_DAY } from '@civilarium/contracts';
import type { BuildingId, BuildingType, GameDay, LedgerEntry, Milliunits, WorldView } from '@civilarium/contracts';
import { HALL, RESERVED } from './accounts.ts';
import { balance } from './ledger.ts';
import { isDry } from './production.ts';
import { population } from './people.ts';
import { isStockAccount } from './ecology.ts';

export type Staple = keyof typeof dailyNeed;

export interface Harvest {
  readonly building: BuildingId;
  readonly type: BuildingType;
  readonly quantity: Milliunits;
  /** The dry season cut this one. */
  readonly dry: boolean;
}

/** One finished day, summed from its ledger entries. */
export interface DayReport {
  readonly day: GameDay;
  readonly made: readonly Harvest[];
  readonly used: Milliunits;
  readonly wasted: Milliunits;
  readonly unmet: Milliunits;
}

/** GDD section 06 keeps time to empty, which counts what comes in, apart from days of consumption, which does not. */
export type Outlook =
  | { readonly kind: 'unknown' | 'growing' | 'empty' }
  | { readonly kind: 'emptying'; readonly days: number };

export interface StockReport {
  /** In the hall, where everyone eats from. */
  readonly stored: Milliunits;
  readonly capacity: Milliunits;
  /** At buildings with no route to the hall. */
  readonly waiting: Milliunits;
  readonly dailyNeed: Milliunits;
  /** Whole days the stores would last with nothing coming in. */
  readonly daysStored: number;
  /** Null until the first day closes. */
  readonly lastDay: DayReport | null;
  readonly outlook: Outlook;
  readonly totalUnmet: Milliunits;
}

const sum = (entries: readonly { readonly quantity: number }[]): Milliunits =>
  milliunits(entries.reduce((total, e) => total + e.quantity, 0));

const dayAt = (entry: LedgerEntry | undefined): number => (entry ? dayOfTick(entry.tick) : 0);

/** The entries of one day. New ones are always at the end, so an old game costs no more than a young one. */
function entriesOf(ledger: readonly LedgerEntry[], day: GameDay): LedgerEntry[] {
  let end = ledger.length;
  while (end > 0 && dayAt(ledger[end - 1]) > day) end -= 1;
  let start = end;
  while (start > 0 && dayAt(ledger[start - 1]) === day) start -= 1;
  return ledger.slice(start, end);
}

/** What the food inspector and the top strip show, read from the ledger the tests audit. */
export function stockReport(world: WorldView, commodity: Staple): StockReport {
  const stored = milliunits(balance(world, HALL, commodity));
  const need = multiply(dailyNeed[commodity], population(world));
  const shortages = world.shortages.filter((s) => s.commodity === commodity);
  const waiting = milliunits(Object.entries(world.accounts)
    .reduce((total, [account, balances]) => (account === HALL || account === RESERVED || isStockAccount(account) ? total : total + balances[commodity]), 0));

  const base = {
    stored, waiting, capacity: milliunits(capacityOf(world, commodity)), dailyNeed: need,
    daysStored: need > 0 ? Math.floor(stored / need) : 0, totalUnmet: sum(shortages),
  };
  if (world.tick < TICKS_PER_DAY) return { ...base, lastDay: null, outlook: { kind: 'unknown' } };

  const day = (dayOfTick(world.tick) - 1) as GameDay;
  const entries = entriesOf(world.ledger, day).filter((e) => e.commodity === commodity);
  const harvests = entries.filter((e) => e.recipeId !== undefined);
  const made = world.buildings.flatMap((b): Harvest[] => {
    const quantity = sum(harvests.filter((e) => e.causeId === `building:${b.id}`));
    return quantity > 0 ? [{ building: b.id, type: b.type, quantity, dry: b.type === 'farm' && isDry(day) }] : [];
  });
  const delivered = sum(harvests.filter((e) => e.destination === HALL));
  const usage = need - delivered;
  return {
    ...base,
    lastDay: {
      day, made,
      used: sum(entries.filter((e) => e.destination === 'external:consumed')),
      wasted: sum(entries.filter((e) => e.destination === 'external:waste')),
      unmet: sum(shortages.filter((s) => dayOfTick(s.tick) === day)),
    },
    outlook: usage <= 0 ? { kind: 'growing' } : stored === 0 ? { kind: 'empty' } : { kind: 'emptying', days: Math.floor(stored / usage) },
  };
}

/** What the day-331 warning says (GDD section 05): the days until the dry season and the food it would leave unmet. */
export interface DryOutlook {
  readonly daysUntil: number;
  readonly stored: Milliunits;
  /** Food short over the whole season if the last day's harvest and meals held, with farms cut to their dry yield. */
  readonly gap: Milliunits;
}

/** From the warning day until the season starts; null at other times. */
export function dryOutlook(world: WorldView): DryOutlook | null {
  const day = dayOfTick(world.tick);
  if (day < drySeason.warningDay || day >= drySeason.firstDay) return null;
  const report = stockReport(world, 'food');
  const made = report.lastDay?.made ?? [];
  const daily = made.reduce((total, m) => total + (m.type === 'farm' ? Math.floor((m.quantity * (dryYieldOf(world) ?? 1000)) / 1000) : m.quantity), 0);
  const days = drySeason.lastDay - drySeason.firstDay + 1;
  return {
    daysUntil: drySeason.firstDay - day, stored: report.stored,
    gap: milliunits(Math.max(0, days * (report.dailyNeed - daily))),
  };
}

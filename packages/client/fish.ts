import type { FishOutlook } from '@civilarium/runtime/messages';
import { amount } from './words.ts';

// Phase 5 Task 4: why a second dock can fail, said before it is built or staffed (TDD M10).

/** The fish stock under a catch: where it stands, where it goes, and the level below which the catch cannot last. */
export function outlookLines(o: FishOutlook): string[] {
  const trend = o.falling > 0 ? `falls ${amount(o.falling)} a day at first and stands at ${amount(o.in90)} in 90 days`
    : o.falling < 0 ? `grows ${amount(-o.falling)} a day at first and stands at ${amount(o.in90)} in 90 days` : 'holds steady';
  return [
    `Fish stock ${amount(o.level)} of 1,000. The docks would ask ${amount(o.request)} a day, so it ${trend}.`,
    o.request === 0 ? 'Nothing is caught, so the stock only grows.'
      : o.threshold === null ? `No stock can keep up with ${amount(o.request)} a day: the most fish ever regrow in a day is 20.`
      : `Regrowth keeps up only while the stock stays above ${amount(o.threshold)}.`,
  ];
}

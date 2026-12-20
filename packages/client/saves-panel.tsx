import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Tick } from '@civilarium/contracts';
import { Button } from './button.tsx';

/** Each tick is a quarter of a day (TDD section 02). Autosaves fall at the start of a day, so most need no hour. */
export function whenText(tick: Tick): string {
  const quarter = tick % TICKS_PER_DAY;
  const day = `Day ${dayOfTick(tick)}`;
  return quarter === 0 ? day : `${day}, ${String((quarter * 24) / TICKS_PER_DAY).padStart(2, '0')}:00`;
}

interface Props {
  /** Null while they are being read. */
  readonly ticks: readonly Tick[] | null;
  readonly onOpen: (tick: Tick) => void;
}

/** The autosaves still kept. PHASE-6: named saves, bookmarks and branches. */
export function SavesPanel({ ticks, onOpen }: Props) {
  return (
    <>
      <h2>Go back</h2>
      <p>What you built after that day is built again, each thing on its own day. Anything new you build replaces it.</p>
      {ticks?.length === 0 && <p>No save could be opened.</p>}
      <ul className="saves">
        {ticks?.map((tick) => <li key={tick}><Button onClick={() => { onOpen(tick); }}>{whenText(tick)}</Button></li>)}
      </ul>
    </>
  );
}

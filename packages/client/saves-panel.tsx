import { dayOfTick, TICKS_PER_DAY } from '@civilarium/contracts';
import type { Tick } from '@civilarium/contracts';
import { useState } from 'react';
import type { SaveEntry } from '@civilarium/runtime/messages';
import { cardLines } from './bookmarks.ts';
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
  /** Every save, bookmarks among them; null while they are being read. */
  readonly entries: readonly SaveEntry[] | null;
  /** With a place, that exact save on its own branch (Phase 6 Task 3); without, the nearest on the branch in play. */
  readonly onOpen: (tick: Tick, place?: { readonly branchId: string; readonly slot: number }) => void;
  /** Names the moment the game is paused at (Phase 6 Task 2). */
  readonly onBookmark: (name: string) => void;
}

/** Bookmarks, then the autosaves still kept. PHASE-6: branches (Task 4). */
export function SavesPanel({ ticks, entries, onOpen, onBookmark }: Props) {
  const [name, setName] = useState('');
  const bookmarks = entries?.filter((e) => e.name !== null && e.problem === null) ?? [];
  const submit = (): void => {
    if (name.trim() === '') return;
    onBookmark(name.trim());
    setName('');
  };
  return (
    <>
      <h2>Bookmark this moment</h2>
      <form onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <label>Name <input value={name} maxLength={60} onChange={(event) => { setName(event.target.value); }} placeholder="Before the drought" /></label>
        <Button disabled={name.trim() === ''} onClick={submit}>Bookmark</Button>
      </form>
      {bookmarks.length > 0 && (
        <ul className="bookmarks">
          {bookmarks.map((b) => (
            <li key={`${b.branchId}:${b.slot}`}>
              <Button onClick={() => { onOpen(b.tick, { branchId: b.branchId, slot: b.slot }); }}>{b.name}, {whenText(b.tick)}</Button>
              <ul>{cardLines(b.card).map((line) => <li key={line}>{line}</li>)}</ul>
            </li>
          ))}
        </ul>
      )}
      <h2>Go back</h2>
      <p>What you built after that day is built again, each thing on its own day. Anything new you build replaces it.</p>
      {ticks?.length === 0 && <p>No save could be opened.</p>}
      <ul className="saves">
        {ticks?.map((tick) => <li key={tick}><Button onClick={() => { onOpen(tick); }}>{whenText(tick)}</Button></li>)}
      </ul>
    </>
  );
}

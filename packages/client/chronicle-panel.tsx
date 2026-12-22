import { useState } from 'react';
import { dayOfTick } from '@civilarium/contracts';
import type { CitizenId, HouseholdId, Tick, WorldView } from '@civilarium/contracts';
import { chronicle } from '@civilarium/runtime/messages';
import type { ChronicleEntry, ChronicleSystem, SaveEntry } from '@civilarium/runtime/messages';
import { cardLines } from './bookmarks.ts';
import { Button } from './button.tsx';
import { entryText, recordText, systemNames } from './chronicle-words.ts';

// Phase 4 Task 10: the chronicle (GDD section 06): dated changes with their subjects and records, filtered by family
// or by system, all with the keyboard.

/** The most entries shown at once, newest first. */
const SHOWN = 60;

interface Props {
  readonly world: WorldView;
  /** Phase 9 Task 2: an earlier settlement's chronicle is only read, so it has no citizens to show and no saves to open. */
  readonly onCitizen?: (citizen: CitizenId) => void;
  /** Phase 6 Task 6: this history's bookmarks, newest first, and how to open one. */
  readonly bookmarks: readonly SaveEntry[];
  readonly onOpen?: (tick: Tick, place: { readonly branchId: string; readonly slot: number }) => void;
  readonly title?: string;
}

type Row = { readonly tick: Tick; readonly entry: ChronicleEntry } | { readonly tick: Tick; readonly bookmark: SaveEntry };

export function ChroniclePanel({ world, onCitizen, bookmarks, onOpen, title = 'Chronicle' }: Props) {
  const [system, setSystem] = useState<ChronicleSystem | null>(null);
  const [family, setFamily] = useState<HouseholdId | null>(null);
  const entries = chronicle(world, { ...(system ? { system } : {}), ...(family !== null ? { householdId: family } : {}) });
  const nameOf = (id: number | undefined) => world.citizens.find((c) => c.id === id)?.name ?? '';
  // Bookmarks are about the whole island, so a filter by system or family leaves them out.
  const rows: Row[] = [
    ...entries.map((entry) => ({ tick: entry.tick, entry })),
    ...(system === null && family === null ? bookmarks.map((bookmark) => ({ tick: bookmark.tick, bookmark })) : []),
  ].sort((a, b) => b.tick - a.tick);
  const families = [...new Set(chronicle(world).flatMap((e) => e.householdIds))].sort((a, b) => a - b)
    .map((id) => ({ id, name: `${nameOf(world.citizens.find((c) => c.householdId === id)?.id)}'s family` }));
  return (
    <>
      <h2>{title}</h2>
      <div role="group" aria-label="Show only a system">
        <Button aria-pressed={system === null} onClick={() => { setSystem(null); }}>All systems</Button>
        {(Object.keys(systemNames) as ChronicleSystem[]).map((s) => (
          <Button key={s} aria-pressed={system === s} onClick={() => { setSystem(s); }}>{systemNames[s]}</Button>
        ))}
      </div>
      <div role="group" aria-label="Show only a family">
        <Button aria-pressed={family === null} onClick={() => { setFamily(null); }}>All families</Button>
        {families.map((f) => (
          <Button key={f.id} aria-pressed={family === f.id} onClick={() => { setFamily(f.id); }}>{f.name}</Button>
        ))}
      </div>
      {rows.length === 0 ? <p>Nothing recorded here yet.</p> : (
        <ol className="chronicle" aria-label="Entries, newest first">
          {rows.slice(0, SHOWN).map((row) => {
            if ('bookmark' in row) {
              const b = row.bookmark;
              return (
                <li key={`bookmark:${b.branchId}:${b.slot}`} data-system="saves">
                  <p>Day {dayOfTick(b.tick)}: Bookmarked {b.name}.</p>
                  <ul className="card">{cardLines(b.card).map((line) => <li key={line}>{line}</li>)}</ul>
                  {onOpen && <p><Button onClick={() => { onOpen(b.tick, { branchId: b.branchId, slot: b.slot }); }}>{`Open ${b.name ?? ''}`}</Button></p>}
                </li>
              );
            }
            const e = row.entry;
            return (
            <li key={e.key} data-system={e.system}>
              <p>Day {e.day}: {entryText(e, world)}</p>
              <p>
                {recordText(e)}
                {onCitizen && e.subjectIds[0] !== undefined && <> <Button onClick={() => { onCitizen(e.subjectIds[0] as CitizenId); }}>{`See ${nameOf(e.subjectIds[0])}`}</Button></>}
              </p>
            </li>
            );
          })}
        </ol>
      )}
    </>
  );
}

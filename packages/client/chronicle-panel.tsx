import { useState } from 'react';
import type { CitizenId, HouseholdId, WorldView } from '@civilarium/contracts';
import { chronicle } from '@civilarium/runtime/messages';
import type { ChronicleSystem } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { entryText, recordText, systemNames } from './chronicle-words.ts';

// Phase 4 Task 10: the chronicle (GDD section 06): dated changes with their subjects and records, filtered by family
// or by system, all with the keyboard.

/** The most entries shown at once, newest first. */
const SHOWN = 60;

export function ChroniclePanel({ world, onCitizen }: { readonly world: WorldView; readonly onCitizen: (citizen: CitizenId) => void }) {
  const [system, setSystem] = useState<ChronicleSystem | null>(null);
  const [family, setFamily] = useState<HouseholdId | null>(null);
  const entries = chronicle(world, { ...(system ? { system } : {}), ...(family !== null ? { householdId: family } : {}) });
  const nameOf = (id: number | undefined) => world.citizens.find((c) => c.id === id)?.name ?? '';
  const families = [...new Set(chronicle(world).flatMap((e) => e.householdIds))].sort((a, b) => a - b)
    .map((id) => ({ id, name: `${nameOf(world.citizens.find((c) => c.householdId === id)?.id)}'s family` }));
  return (
    <>
      <h2>Chronicle</h2>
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
      {entries.length === 0 ? <p>Nothing recorded here yet.</p> : (
        <ol className="chronicle" aria-label="Entries, newest first">
          {entries.slice(0, SHOWN).map((e) => (
            <li key={e.key} data-system={e.system}>
              <p>Day {e.day}: {entryText(e, world)}</p>
              <p>
                {recordText(e)}
                {e.subjectIds[0] !== undefined && <> <Button onClick={() => { onCitizen(e.subjectIds[0] as CitizenId); }}>{`See ${nameOf(e.subjectIds[0])}`}</Button></>}
              </p>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

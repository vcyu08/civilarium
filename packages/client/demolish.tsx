import { useState } from 'react';
import type { Building, Ruin, World } from '@civilarium/contracts';
import { demolitionPreview } from '@civilarium/runtime/messages';
import type { CommandContent, DemolitionPreview } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { amount } from './words.ts';

// Phase 4 Task 9, decision 9: demolition returns a quarter of the materials and previews displacement first
// (GDD section 03). The first press shows what would happen; only the second pulls the building down.

const names = (ids: readonly number[], nameOf: (id: number) => string): string => ids.map(nameOf).join(', ');

/** The preview in words: the materials back, then everyone it displaces. */
export function previewLines(p: DemolitionPreview, nameOf: (citizenId: number) => string, householdName: (householdId: number) => string): string[] {
  return [
    `${amount(p.back.wood)} wood and ${amount(p.back.stone)} stone come back, a quarter of the cost.`,
    ...(p.jobs.length > 0 ? [`Loses work: ${names(p.jobs, nameOf)}.`] : []),
    ...(p.students.length > 0 ? [`Loses a school place: ${names(p.students, nameOf)}.`] : []),
    ...(p.moves.length > 0 ? [`Moves to other beds: ${names(p.moves, householdName)}.`] : []),
    ...(p.leaves.length > 0 ? [`No beds left, so they leave the island: ${names(p.leaves, householdName)}.`] : []),
    ...(p.jobs.length + p.students.length + p.moves.length + p.leaves.length === 0 ? ['Nobody is displaced.'] : []),
  ];
}

export function DemolishControl({ world, building, onCommand }: {
  readonly world: World; readonly building: Building; readonly onCommand: (command: CommandContent) => void;
}) {
  const [asked, setAsked] = useState(false);
  if (building.type === 'hall') return <p>The town hall is protected from demolition.</p>;
  const preview = asked ? demolitionPreview(world, building.id) : null;
  const nameOf = (id: number) => world.citizens.find((c) => c.id === id)?.name ?? '';
  const householdName = (id: number) => `${nameOf(world.households.find((h) => h.id === id)?.memberIds[0] ?? 0)}'s household`;
  if (!preview) return <div className="actions"><Button onClick={() => { setAsked(true); }}>Demolish…</Button></div>;
  return (
    <section aria-label="Demolish">
      <h3>Demolish this?</h3>
      <ul>{previewLines(preview, nameOf, householdName).map((line) => <li key={line}>{line}</li>)}</ul>
      <div className="actions">
        <Button onClick={() => { onCommand({ type: 'Demolish', buildingId: building.id, tileRevision: world.tileRevisions[building.tileId - 1] ?? 0 }); setAsked(false); }}>Demolish</Button>
        <Button onClick={() => { setAsked(false); }}>Keep it</Button>
      </div>
    </section>
  );
}

/**
 * Phase 9 Task 3 (decision 2): clearing a ruin is a demolition that pays back half its materials. No one lives or works
 * there, so the preview has only the materials.
 */
export function ClearRuinControl({ world, ruin, onCommand }: {
  readonly world: World; readonly ruin: Ruin; readonly onCommand: (command: CommandContent) => void;
}) {
  const [asked, setAsked] = useState(false);
  const preview = asked ? demolitionPreview(world, ruin.id) : null;
  if (!preview) return <div className="actions"><Button onClick={() => { setAsked(true); }}>Clear the ruin…</Button></div>;
  return (
    <section aria-label="Clear the ruin">
      <h3>Clear this ruin?</h3>
      <p>{`${amount(preview.back.wood)} wood and ${amount(preview.back.stone)} stone come back, half the cost of the building it was.`}</p>
      <div className="actions">
        <Button onClick={() => { onCommand({ type: 'Demolish', buildingId: ruin.id, tileRevision: world.tileRevisions[ruin.tileId - 1] ?? 0 }); setAsked(false); }}>Clear it</Button>
        <Button onClick={() => { setAsked(false); }}>Leave it</Button>
      </div>
    </section>
  );
}

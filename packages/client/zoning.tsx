import type { TileId, WorldView } from '@civilarium/contracts';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { zoningOf } from './zoning-words.ts';

// Phase 8 Task 8 (decision 9; TDD M06, prototype form): zone a vacant cell for houses, and answer what it proposes.

interface Props {
  readonly world: WorldView;
  readonly tile: TileId;
  readonly onCommand: (command: CommandContent) => void;
}

export function ZoneControl({ world, tile, onCommand }: Props) {
  const zoning = zoningOf(world, tile);
  if (!zoning) return null;
  const tileRevision = world.tileRevisions[tile - 1] ?? 0;
  return (
    <section className="zoning" aria-label="Zoning">
      <Button aria-pressed={zoning.zoned} onClick={() => { onCommand({ type: 'ZoneCell', tileId: tile, tileRevision, zoned: !zoning.zoned }); }}>
        Zoned for houses
      </Button>
      <p>{zoning.note}</p>
      {zoning.proposal && <ProposalAnswer id={zoning.proposal.id} line={zoning.proposal.line} onCommand={onCommand} />}
    </section>
  );
}

export function ProposalAnswer({ id, line, onCommand }: { readonly id: number; readonly line: string; readonly onCommand: (command: CommandContent) => void }) {
  return (
    <div role="group" aria-label={line}>
      <p>{line}</p>
      <Button onClick={() => { onCommand({ type: 'AnswerDevelopment', proposalId: id, accept: true }); }}>Build the house</Button>
      <Button onClick={() => { onCommand({ type: 'AnswerDevelopment', proposalId: id, accept: false }); }}>Decline</Button>
    </div>
  );
}

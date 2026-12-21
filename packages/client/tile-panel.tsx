import type { CitizenId, TileId, World } from '@civilarium/contracts';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { peopleAt } from './citizen.ts';
import { describeTile, plannedAt } from './describe.ts';

interface Props {
  readonly world: World;
  readonly tile: TileId;
  readonly onCommand: (command: CommandContent) => void;
  readonly onCitizen: (citizen: CitizenId) => void;
}

export function TilePanel({ world, tile, onCommand, onCitizen }: Props) {
  const { title, lines } = describeTile(world, tile);
  const project = plannedAt(world, tile);
  const people = peopleAt(world, tile);
  return (
    <>
      <h2>{title}</h2>
      <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
      {people.length > 0 && (
        <ul className="people" aria-label="People here">
          {people.map((c) => <li key={c.id}><Button onClick={() => { onCitizen(c.id); }}>{c.name}</Button></li>)}
        </ul>
      )}
      {project && (
        <div className="actions">
          <Button onClick={() => {
            onCommand({ type: 'CancelProject', queueId: project.id, targetRevision: world.tileRevisions[tile - 1] ?? 0 });
          }}>Cancel work</Button>
          {/* GDD section 03. */}
          <p>{project.state === 'queued' ? 'All materials come back.' : 'Half the materials come back.'}</p>
        </div>
      )}
    </>
  );
}

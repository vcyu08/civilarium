import type { TileId, World } from '@civilarium/contracts';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { describeTile, plannedAt } from './describe.ts';

interface Props {
  readonly world: World;
  readonly tile: TileId;
  readonly onCommand: (command: CommandContent) => void;
}

export function TilePanel({ world, tile, onCommand }: Props) {
  const { title, lines } = describeTile(world, tile);
  const project = plannedAt(world, tile);
  return (
    <>
      <h2>{title}</h2>
      <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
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

import type { CitizenId, World } from '@civilarium/contracts';
import { Button } from './button.tsx';
import { describeCitizen } from './citizen.ts';

interface Props {
  readonly world: World;
  readonly citizen: CitizenId;
  readonly pinned: boolean;
  readonly onPin: (citizen: CitizenId | null) => void;
  readonly onFollow: (citizen: CitizenId) => void;
}

/** GDD section 04: one citizen's card. Pinning keeps them in the top strip, with a way back to them. */
export function CitizenCard({ world, citizen, pinned, onPin, onFollow }: Props) {
  const card = describeCitizen(world, citizen);
  if (!card) return <p>Nobody by that name lives here.</p>;
  return (
    <article className="citizen" aria-label={`${card.name}'s card`}>
      <h2>{card.name}</h2>
      <ul>{card.lines.map((line) => <li key={line}>{line}</li>)}</ul>
      <h3>Last choices</h3>
      {card.choices.length === 0 ? <p>No choices yet.</p> : <ol>{card.choices.map((text) => <li key={text}>{text}</li>)}</ol>}
      {card.closed !== null && <p className="closed">{card.closed} The story ends here.</p>}
      <div className="actions">
        {card.closed === null && (
          <Button aria-pressed={pinned} onClick={() => { onPin(pinned ? null : citizen); }}>{pinned ? 'Unpin' : 'Pin'}</Button>
        )}
        {card.follow !== null && (
          <Button onClick={() => { if (card.follow) onFollow(card.follow.id); }}>
            Follow {card.follow.name}, {card.follow.relation === 'child' ? 'their child' : 'their student'}
          </Button>
        )}
      </div>
    </article>
  );
}

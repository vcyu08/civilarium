import type { World } from '@civilarium/contracts';
import { buildOptions, fishOutlook, fishRequest, forecast } from '@civilarium/runtime/messages';
import { outlookLines } from './fish.ts';
import { Button } from './button.tsx';
import { costText } from './build-tray.tsx';
import { pairKey } from './layout.ts';
import { draftOf, judgeDraft } from './mode.ts';
import type { Mode } from './mode.ts';
import { amount, plural, refusalText, workNames } from './words.ts';

interface Props {
  readonly world: World;
  /** The list of cells is open, so the player may be using the keyboard. */
  readonly keys: boolean;
  readonly mode: Extract<Mode, { kind: 'building' | 'path' }>;
  readonly onBuild: () => void;
  readonly onCancel: () => void;
}

/** GDD section 06: select, preview on a cell, confirm. */
export function PlacePanel({ world, keys, mode, onBuild, onCancel }: Props) {
  const draft = draftOf(world, mode);
  const answer = draft && judgeDraft(world, draft);
  const type = mode.kind === 'building' ? mode.type
    : draft?.type === 'PlacePath' && world.map.river.some((r) => pairKey(r) === pairKey(draft.edge)) ? 'bridge' : 'path';
  const option = buildOptions(world).find((o) => o.type === type);
  const yields = mode.kind === 'building' && mode.tile !== null && answer?.ok ? forecast(world, mode.type, mode.tile) : null;
  const prompt = mode.kind === 'building' ? keys ? 'Choose a cell from the list or the map.' : 'Choose a cell on the map.'
    : mode.from === null ? 'Choose the cell where the path starts.' : 'Now choose a cell next to it.';
  return (
    <>
      <h2>{workNames[type]}</h2>
      {option && <p>{costText(option)}. {plural(option.days, 'day')} of work for the full crew.</p>}
      {!answer && <p>{prompt}</p>}
      {answer && !answer.ok && <p className="refusal">{refusalText(answer.reason, mode.kind === 'building' ? mode.type : undefined)}</p>}
      {yields && (
        <dl>
          <div><dt>With every job filled</dt> <dd>{amount(yields.quantity)} {yields.commodity} a day</dd></div>
          <div><dt>Workers needed</dt> <dd>{yields.jobs} ({yields.idle} free now)</dd></div>
          <div><dt>Walk from the nearest house</dt> <dd>{yields.walkMinutes} minutes</dd></div>
        </dl>
      )}
      {yields && mode.kind === 'building' && mode.type === 'dock' && mode.tile !== null && (
        <ul aria-label="Fish stock">{outlookLines(fishOutlook(world, fishRequest(world, { add: mode.tile }))).map((line) => <li key={line}>{line}</li>)}</ul>
      )}
      {keys && answer?.ok && <p>Press Enter to build.</p>}
      <div className="actions">
        <Button className="main" disabled={!answer?.ok} onClick={onBuild}>Build</Button>
        <Button onClick={onCancel}>{mode.kind === 'path' ? 'Done' : 'Cancel'}</Button>
      </div>
    </>
  );
}

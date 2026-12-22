import type { World } from '@civilarium/contracts';
import { HALL, buildOptions } from '@civilarium/runtime/messages';
import type { BuildOption } from '@civilarium/runtime/messages';
import type { MouseEvent } from 'react';
import { Button } from './button.tsx';
import { Icon } from './icon.tsx';
import { amount, workNames } from './words.ts';

export type Choice = Exclude<BuildOption['type'], 'bridge'>;

interface Props {
  readonly world: World;
  readonly chosen: Choice | null;
  readonly onChoose: (type: Choice, event: MouseEvent<HTMLElement>) => void;
}

export const costText = ({ wood, stone }: Pick<BuildOption, 'wood' | 'stone'>): string =>
  [...(wood > 0 ? [`${amount(wood)} wood`] : []), ...(stone > 0 ? [`${amount(stone)} stone`] : [])].join(', ');

function noteOf({ technology, missing, ...cost }: BuildOption): string {
  if (technology !== null) return `Needs ${technology.charAt(0).toUpperCase()}${technology.slice(1)}`;
  const [short] = missing;
  return short ? `Needs ${amount(short.quantity)} more ${short.commodity}` : costText(cost);
}

export function BuildTray({ world, chosen, onChoose }: Props) {
  const hall = world.accounts[HALL];
  return (
    <nav className="tray" aria-label="Build">
      <p className="stock"><b>{amount(hall?.wood ?? 0)}</b> wood <b>{amount(hall?.stone ?? 0)}</b> stone</p>
      {/* Firefox would otherwise stop at the scrolling list itself before its first button. */}
      <ul tabIndex={-1}>
        {buildOptions(world).map((option) => {
          // The map decides whether an edge needs a bridge, so paths and bridges are one choice.
          const { type } = option;
          if (type === 'bridge') return null;
          const open = option.technology === null && option.missing.length === 0;
          return (
            <li key={type}>
              {/* Still focusable when unavailable, so a keyboard or screen reader can find out why. */}
              <Button
                aria-disabled={!open} aria-pressed={chosen === type} onClick={(event) => { if (open) onChoose(type, event); }}
                // Phase 9 Task 6: the tray scrolls sideways on a narrow screen, so a button Tab reaches is brought into
                // sight (WCAG 2.4.11).
                onFocus={(event) => { event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
              >
                <Icon type={type} /> <b>{workNames[type]}</b> <small>{noteOf(option)}</small>
              </Button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

import type { World } from '@civilarium/contracts';
import { HALL, buildOptions } from '@civilarium/runtime/messages';
import type { BuildOption } from '@civilarium/runtime/messages';
import { Icon } from './icon.tsx';
import { amount, workNames } from './words.ts';

export type Choice = Exclude<BuildOption['type'], 'bridge'>;

interface Props {
  readonly world: World;
  readonly chosen: Choice | null;
  readonly onChoose: (type: Choice) => void;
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
      <ul>
        {buildOptions(world).map((option) => {
          // The map decides whether an edge needs a bridge, so paths and bridges are one choice.
          const { type } = option;
          if (type === 'bridge') return null;
          const open = option.technology === null && option.missing.length === 0;
          return (
            <li key={type}>
              {/* Still focusable when unavailable, so a keyboard or screen reader can find out why. */}
              <button type="button" aria-disabled={!open} aria-pressed={chosen === type} onClick={() => { if (open) onChoose(type); }}>
                <Icon type={type} /> <b>{workNames[type]}</b> <small>{noteOf(option)}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

import { palette as c } from './palette.ts';

// 1.2 Task 2: a still picture of each game's island on its start-screen card, drawn in the map's own colors
// (docs/Civilarium_Style_Sheet.html). It is decoration: the card's title and line say everything it shows.

type Kind = 'island' | 'rival' | 'campaign';

const R = 9;
const W = Math.sqrt(3) * R;

/** A pointy-top hexagon around a centre. */
function hex(x: number, y: number): string {
  return [[0, -R], [W / 2, -R / 2], [W / 2, R / 2], [0, R], [-W / 2, R / 2], [-W / 2, -R / 2]]
    .map(([dx = 0, dy = 0]) => `${(x + dx).toFixed(1)},${(y + dy).toFixed(1)}`).join(' ');
}

/** Cells by row and column, offset every other row, with their ground colors. */
const ISLAND: readonly (readonly [number, number, string])[] = [
  [0, 1, c.forest], [0, 2, c.grass], [0, 3, c.hills],
  [1, 0, c.forest], [1, 1, c.grass], [1, 2, c.fertile], [1, 3, c.grass], [1, 4, c.rock],
  [2, 1, c.grass], [2, 2, c.grass], [2, 3, c.hills],
];
const at = (row: number, col: number, left: number): readonly [number, number] => [left + col * W + (row % 2 ? 0 : W / 2), 18 + row * R * 1.5];

function House({ x, y, roof }: { readonly x: number; readonly y: number; readonly roof: string }) {
  return (
    <g>
      <rect x={x - 3} y={y - 1} width={6} height={4} fill={c.wall} />
      <polygon points={`${x - 4},${y - 1} ${x},${y - 5} ${x + 4},${y - 1}`} fill={roof} />
    </g>
  );
}

function Island({ left, roofs }: { readonly left: number; readonly roofs: string }) {
  const [hx, hy] = at(1, 2, left);
  const [ax, ay] = at(1, 1, left);
  const [bx, by] = at(2, 2, left);
  return (
    <g>
      {ISLAND.map(([row, col, color]) => {
        const [x, y] = at(row, col, left);
        return <polygon key={`${row}-${col}`} points={hex(x, y)} fill={color} stroke={c.ink} strokeOpacity={0.15} strokeWidth={0.6} />;
      })}
      <House x={hx} y={hy} roof={roofs} />
      <House x={ax} y={ay} roof={c.homeRoof} />
      <House x={bx} y={by} roof={c.homeRoof} />
    </g>
  );
}

export function GamePicture({ kind }: { readonly kind: Kind }) {
  return (
    <svg className="game-picture" viewBox="0 0 120 72" aria-hidden="true" focusable="false">
      <rect width="120" height="72" rx="6" fill={c.sea} />
      {kind === 'rival' ? (
        <>
          <path d="M60 0 C54 24 66 46 60 72" stroke={c.river} strokeWidth={5} fill="none" />
          <g transform="translate(-8 8) scale(0.72)"><Island left={8} roofs={c.hallRoof} /></g>
          <g transform="translate(58 8) scale(0.72)"><Island left={8} roofs={c.hallRoof} /></g>
        </>
      ) : (
        <g transform="translate(-14 -3) scale(1.25)"><Island left={16} roofs={kind === 'campaign' ? c.stone : c.hallRoof} /></g>
      )}
      {kind === 'campaign' && <path d="M98 62 l5 -6 l5 6 z M106 66 h8 v3 h-8 z" fill={c.boulder} />}
    </svg>
  );
}

import type { TileId, WorldView } from '@civilarium/contracts';
import { isCoastal } from '@civilarium/runtime/messages';
import { describeTile } from './describe.ts';
import { tileOf } from './layout.ts';
import { draftOf, judgeDraft, tapTile } from './mode.ts';
import type { Mode } from './mode.ts';

export interface ListedCell {
  readonly tile: TileId;
  readonly name: string;
}

export interface CellGroup {
  readonly title: string;
  readonly cells: readonly ListedCell[];
}

/** In the order of `Tile.neighbors`. North is the top of the map as it opens. */
const compass = ['East', 'South-east', 'South-west', 'West', 'North-west', 'North-east'] as const;

/** Rows run from the north and cells from the west, both from 1. */
export function placeOf(world: WorldView, id: TileId): string {
  const { q, r } = tileOf(world, id);
  const row = world.map.tiles.filter((t) => t.r === r).sort((a, b) => a.q - b.q);
  return `Row ${r - Math.min(...world.map.tiles.map((t) => t.r)) + 1}, cell ${row.findIndex((t) => t.q === q) + 1}`;
}

function whatIsAt(world: WorldView, id: TileId): string {
  const { title } = describeTile(world, id);
  return isCoastal(tileOf(world, id)) ? `${title}, on the coast` : title;
}

/**
 * Every cell in words, the most useful first, so that the list does all that tapping the map does
 * (GDD section 06). A long list in map order would make a keyboard player hunt for what others see at a glance.
 */
export function cellGroups(world: WorldView, mode: Mode): CellGroup[] {
  const all = world.map.tiles.map((t): ListedCell => ({ tile: t.id, name: `${placeOf(world, t.id)}: ${whatIsAt(world, t.id)}` }));
  const split = (groups: readonly (readonly [string, readonly ListedCell[]])[]): CellGroup[] => {
    const listed = new Set(groups.flatMap(([, cells]) => cells.map((c) => c.tile)));
    return [...groups, ['Other cells', all.filter((c) => !listed.has(c.tile))] as const]
      .filter(([, cells]) => cells.length > 0).map(([title, cells]) => ({ title, cells }));
  };
  const answerFor = (tile: TileId) => {
    const draft = draftOf(world, tapTile(world, mode, tile));
    return draft ? judgeDraft(world, draft) : null;
  };

  if (mode.kind === 'building') {
    const answers = new Map(all.map((c) => [c.tile, answerFor(c.tile)]));
    return split([
      ['Can be built here', all.filter((c) => answers.get(c.tile)?.ok)],
      ['Needs a finished path first', all.filter((c) => {
        const answer = answers.get(c.tile);
        return answer && !answer.ok && answer.reason === 'no-path-access';
      })],
    ]);
  }
  if (mode.kind === 'path') {
    if (mode.from !== null) {
      const next = tileOf(world, mode.from).neighbors.flatMap((tile, i): ListedCell[] =>
        (tile !== null && answerFor(tile)?.ok ? [{ tile, name: `${compass[i] ?? ''}: ${whatIsAt(world, tile)}` }] : []));
      return split([['Next to the start', next]]);
    }
    const reached = new Set(world.edges.flatMap((e) => e.endpoints));
    return split([['Already on a path', all.filter((c) => reached.has(c.tile))]]);
  }
  return [{ title: 'All cells', cells: all }];
}

/** The cell the player has settled on so far. */
export const targetOf = (mode: Mode): TileId | null =>
  (mode.kind === 'look' || mode.kind === 'building' ? mode.tile : mode.kind === 'path' ? mode.to : null);

/** Where the list's cursor goes when the player starts something new. */
export function startingCell(world: WorldView, groups: readonly CellGroup[], mode: Mode): TileId | null {
  const hall = world.buildings.find((b) => b.type === 'hall')?.tileId;
  return targetOf(mode) ?? (mode.kind === 'building' || mode.kind === 'path' ? undefined : hall) ?? groups[0]?.cells[0]?.tile ?? null;
}

import type { TileId, World } from '@civilarium/contracts';
import { buildOptions } from '@civilarium/runtime/messages';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { cellGroups, startingCell, targetOf } from './cells.ts';
import { actionOf } from './key-map.ts';
import type { KeyAction, KeyMap } from './key-map.ts';
import type { Mode } from './mode.ts';

interface Props {
  readonly world: World;
  readonly mode: Mode;
  /** The cursor moved, so the map can show where it is. */
  readonly onPoint: (tile: TileId | null) => void;
  /** The same as a tap on the map. */
  readonly onChoose: (tile: TileId) => void;
  readonly onConfirm: () => void;
  /** Phase 9 Task 5: the keys the player chose. */
  readonly keys: KeyMap;
}

const PAGE = 6;
const moves: Partial<Readonly<Record<KeyAction, number>>> = {
  cellNext: 1, cellPrevious: -1, cellPageDown: PAGE, cellPageUp: -PAGE, cellFirst: -Infinity, cellLast: Infinity,
};
const optionId = (tile: TileId): string => `cell-${tile}`;

/**
 * Arrow keys move a cursor (or the keys the player chose). Enter chooses that cell, and Enter on the chosen cell confirms. It is not a `select`
 * because Chromium draws a chosen row in its own colors, which cannot be made readable on this background.
 */
export function CellList({ world, mode, onPoint, onChoose, onConfirm, keys }: Props) {
  const list = useRef<HTMLDivElement>(null);
  // Judging 91 cells is too much to repeat with every copy of the world at 20x, so do it only when an answer could change.
  const version = JSON.stringify([
    world.topologyVersion, world.queue.map((p) => [p.id, p.state]), world.buildings.length,
    buildOptions(world).map((o) => o.missing.length),
  ]);
  const groups = useMemo(() => cellGroups(world, mode), [version, mode]);
  const [cursor, setCursor] = useState<TileId | null>(() => startingCell(world, groups, mode));

  const latest = useRef({ world, groups, onPoint });
  // Layout effects, because updates from ordinary ones wait their turn. Enough waiting keys make React drop one.
  useLayoutEffect(() => { latest.current = { world, groups, onPoint }; });
  useLayoutEffect(() => { setCursor(startingCell(latest.current.world, latest.current.groups, mode)); }, [mode]);
  useLayoutEffect(() => {
    latest.current.onPoint(cursor);
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [cursor, groups]);
  useEffect(() => {
    list.current?.focus();
    return () => { latest.current.onPoint(null); };
  }, []);

  const onKeyDown = (event: KeyboardEvent): void => {
    const action = actionOf(keys, event);
    if (action === null) return;
    if (action === 'confirm' && cursor !== null) {
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;
      if (cursor === targetOf(mode)) onConfirm();
      else onChoose(cursor);
      return;
    }
    const by = moves[action];
    if (by === undefined) return;
    event.preventDefault();
    const order = groups.flatMap((g) => g.cells.map((c) => c.tile));
    const to = Math.max(0, Math.min(order.length - 1, order.findIndex((tile) => tile === cursor) + by));
    setCursor(order[to] ?? cursor);
  };

  return (
    <div className="cells">
      <h3 id="cells-title">List of cells</h3>
      <div
        ref={list} role="listbox" tabIndex={0} aria-labelledby="cells-title" onKeyDown={onKeyDown}
        aria-activedescendant={cursor === null ? undefined : optionId(cursor)}
      >
        {groups.map((group, i) => (
          <div key={group.title} role="group" aria-labelledby={`cells-group-${i}`}>
            <p id={`cells-group-${i}`}>{group.title}</p>
            {group.cells.map(({ tile, name }) => (
              // A click has no second step, so it chooses at once.
              <div key={tile} id={optionId(tile)} role="option" aria-selected={tile === cursor} onClick={() => { setCursor(tile); onChoose(tile); }}>
                {name}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

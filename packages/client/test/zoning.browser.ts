import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { CommandContent } from '@civilarium/runtime/messages';
import { createVillage } from '@civilarium/sim-core';
import type { TileId } from '@civilarium/contracts';
import { ZoneControl } from '../zoning.tsx';
import { BudgetPanel } from '../budget-panel.tsx';

// Phase 8 Task 8: zoning a cell and answering a proposed house, by keyboard.

let root: Root | null = null;
let page: HTMLElement | null = null;
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; });

function mount(node: ReturnType<typeof createElement>): HTMLElement {
  page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(node);
  return page;
}

test('the cell panel zones a vacant cell by keyboard, with its state pressed', async () => {
  const world = createVillage('aurel', { rival: true });
  const cell = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id))?.id ?? (1 as TileId);
  const sent: CommandContent[] = [];
  const shown = mount(createElement(ZoneControl, { world, tile: cell, onCommand: (c: CommandContent) => { sent.push(c); } }));
  await expect.poll(() => shown.querySelector('button[aria-pressed]')).not.toBeNull();
  expect(shown.querySelector('button')?.getAttribute('aria-pressed')).toBe('false');
  (shown.querySelector('button') as HTMLButtonElement).focus();
  await userEvent.keyboard('{Enter}');
  expect(sent).toEqual([{ type: 'ZoneCell', tileId: cell, tileRevision: 0, zoned: true }]);
});

test('a proposed house waits in the budget panel, worded, with Build and Decline', async () => {
  const world = createVillage('aurel', { rival: true });
  const cell = world.map.tiles.find((t) => !world.buildings.some((b) => b.tileId === t.id))?.id ?? (1 as TileId);
  world.development = { zoned: [cell], proposals: [{ id: 77 as never, tileId: cell, chance: 240, tick: world.tick }], lastDraws: [] };
  const sent: CommandContent[] = [];
  const shown = mount(createElement(BudgetPanel, { world, onCommand: (c: CommandContent) => { sent.push(c); } }));
  await expect.poll(() => shown.querySelector('section[aria-label="Waiting for your answer"]')).not.toBeNull();
  const group = shown.querySelector('section[aria-label="Waiting for your answer"] [role="group"]');
  expect(group?.getAttribute('aria-label')).toBe(`Cell ${cell}: Settlers propose a house here (a 24% chance this month). It costs 10 wood, 2 stone from the hall. It lapses if you clear the zoning.`);
  const build = [...(group?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Build the house');
  build?.focus();
  await userEvent.keyboard('{Enter}');
  expect(sent).toEqual([{ type: 'AnswerDevelopment', proposalId: 77, accept: true }]);
});

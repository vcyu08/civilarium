import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { createVillage } from '@civilarium/sim-core';
import type { CommandContent } from '@civilarium/runtime/messages';
import { TilePanel } from '../tile-panel.tsx';

// Phase 4 Task 9: the displacement preview comes first; only a second press demolishes (GDD section 03).

test('pressing Demolish shows the preview and sends nothing; confirming sends the command', async () => {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm' && b.assignedIds.length > 0);
  if (!farm) throw new Error('no staffed farm');
  const sent: CommandContent[] = [];
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  await act(async () => {
    root.render(createElement(TilePanel, { world, tile: farm.tileId, onCommand: (c: CommandContent) => { sent.push(c); }, onCitizen: () => undefined, onBoard: () => undefined }));
  });
  const button = (name: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === name);
  expect(button('Demolish')).toBeUndefined();
  await act(async () => { button('Demolish…')?.click(); });
  expect(page.textContent).toContain('3 wood and 0 stone come back, a quarter of the cost.');
  expect(page.textContent).toContain('Loses work:');
  expect(sent).toEqual([]);
  await act(async () => { button('Demolish')?.click(); });
  expect(sent).toEqual([{ type: 'Demolish', buildingId: farm.id, tileRevision: 0 }]);
  root.unmount();
  page.remove();
});

test('a ruin is described, and clearing it shows half the cost back first, then sends the demolition', async () => {
  const plain = createVillage('aurel');
  const free = plain.map.tiles.find((t) => t.terrain === 'grass' && !plain.buildings.some((b) => b.tileId === t.id));
  if (!free) throw new Error('no free grass');
  // Phase 9 Task 3: a later settlement of a campaign, with an earlier settlement's farm in ruins.
  const world = createVillage('aurel', { founding: { settlement: 2, ruins: [{ type: 'farm', tileId: free.id }], discoveries: [] } });
  const ruin = world.campaign?.ruins[0];
  if (!ruin) throw new Error('no ruin');
  const sent: CommandContent[] = [];
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  await act(async () => {
    root.render(createElement(TilePanel, { world, tile: ruin.tileId, onCommand: (c: CommandContent) => { sent.push(c); }, onCitizen: () => undefined, onBoard: () => undefined }));
  });
  const button = (name: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === name);
  expect(page.querySelector('h2')?.textContent).toBe('Ruin of a farm');
  expect(page.textContent).toContain('Left by an earlier settlement, standing empty');
  expect(button('Demolish…')).toBeUndefined();
  await act(async () => { button('Clear the ruin…')?.click(); });
  // A farm costs 12 wood and 2 stone; half is 6 and 1 (approved).
  expect(page.textContent).toContain('6 wood and 1 stone come back, half the cost of the building it was.');
  expect(sent).toEqual([]);
  await act(async () => { button('Clear it')?.click(); });
  expect(sent).toEqual([{ type: 'Demolish', buildingId: ruin.id, tileRevision: 0 }]);
  root.unmount();
  page.remove();
});

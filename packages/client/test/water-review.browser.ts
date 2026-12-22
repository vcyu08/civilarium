import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { World } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import type { CommandContent } from '@civilarium/runtime/messages';
import { WaterPanel } from '../water-panel.tsx';

// Phase 8 Task 3: the water panel's review, in a rival game only, answered by keyboard.

let root: Root | null = null;
const page = document.createElement('div');
afterEach(() => { root?.unmount(); root = null; page.remove(); });

function show(world: World, sent: CommandContent[]): void {
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(WaterPanel, { world, onCommand: (command: CommandContent) => { sent.push(command); } }));
}

test('an island game\'s water panel has no review', async () => {
  show(createVillage('aurel'), []);
  await expect.poll(() => page.querySelector('h2')?.textContent).toBe('Water');
  expect(page.querySelector('.water-review')).toBeNull();
});

test('in a rival game the review says what is in force, which choice stands, and takes a new one by keyboard', async () => {
  const world = createVillage('aurel', { rival: true });
  if (world.rival) {
    world.rival.reviews = [{ year: 1, mine: 'conserve', theirs: 'extract', scores: [1, 6], trust: { mine: 400, theirs: 600 } }];
    world.rival.inForce = { mine: 'conserve', theirs: 'extract' };
  }
  const sent: CommandContent[] = [];
  show(world, sent);
  await expect.poll(() => page.querySelector('.water-review') !== null).toBe(true);
  const text = page.querySelector('.water-review')?.textContent ?? '';
  expect(text).toContain('This year you conserve and they extract. At the next review you will conserve.');
  expect(text).toContain('Year 1: you chose to conserve and they chose to extract. Scores 1 to 6.');
  const buttons = [...page.querySelectorAll<HTMLButtonElement>('.water-review button')];
  expect(buttons.map((b) => [b.textContent, b.getAttribute('aria-pressed')])).toEqual([
    ['Conserve: draw only the village\'s need', 'true'], ['Extract: draw half as much again, for irrigation', 'false'],
  ]);
  buttons[1]?.focus();
  await userEvent.keyboard('{Enter}');
  expect(sent).toEqual([{ type: 'SetWaterChoice', choice: 'extract' }]);
});

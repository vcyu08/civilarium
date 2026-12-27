import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { RESEARCH_IDS } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, knownFromStart } from '@civilarium/sim-core';
import { record } from '@civilarium/sim-systems';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { audit } from './audit.ts';

// Civilarium 1.1 Task 4 (decision 4): the goal line in the top strip counts the leading streak as it grows, a streak
// that ends is said with the condition that failed, and the line opens the victories in Research.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
});
afterEach(async () => { root?.unmount(); root = null; document.body.replaceChildren(); styles.remove(); await browserPage.viewport(414, 896); });

/**
 * Antiquity open with every discovery, eight graduates, and water for all: Learning holds and its streak of 3 grows.
 * Prosperity's streak of 5 cannot hold with 20 residents of 35, so it resets at the first day close.
 */
function learning(): World {
  const world = createVillage('aurel');
  knownFromStart(world, RESEARCH_IDS);
  for (const c of world.citizens.slice(0, 8)) record(world, 'graduation', [c.id]);
  world.victory = { ...world.victory, streaks: { prosperity: 5, stewardship: 0, learning: 3 } };
  return world;
}

test('the goal line grows with the streak, a reset says what failed, and the line opens Research', { timeout: 30_000 }, async () => {
  // Wide enough for the whole strip; on a phone the goal line waits behind More, with the other readings.
  await browserPage.viewport(1280, 800);
  const database = `goals-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(learning(), 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  const goals = () => page.querySelector('.goals')?.textContent ?? '';
  await expect.poll(goals, { timeout: 10_000 }).toBe('Goals Prosperity 5 of 360 days');
  audit(page, 'goal line');

  // Everything said, as it is said: a later announcement may replace a line before a poll reads it.
  // The whole page is watched and the region read afresh, so a status region that React mounts again is still heard
  // (CI run 52043092613 heard nothing on WebKit when only the first region was watched).
  const said: string[] = [];
  if (!page.querySelector('.spoken')) throw new Error('no status region');
  new MutationObserver(() => {
    const now = page.querySelector('.spoken')?.textContent ?? '';
    if (now !== '' && now !== said.at(-1)) said.push(now);
  }).observe(page, { childList: true, characterData: true, subtree: true });
  const fast = [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.getAttribute('aria-label') === 'Play at 5 times speed');
  if (!fast) throw new Error('no speed');
  await userEvent.click(fast);
  await expect.poll(() => Number(/Learning (\d+) of 360/.exec(goals())?.[1] ?? 0), { timeout: 15_000 }).toBeGreaterThanOrEqual(5);
  await expect.poll(() => said.join(' '), { timeout: 5_000 }).toContain('Prosperity’s streak ended. Reset on day 1: residents was 20, short of 35 by 15. It had held 5 days.');

  // Paused, then pressed by keyboard: a day already under way can still change the line's name after the pause, and a
  // pointer click finds its button by that name.
  await userEvent.click(page.querySelector('[aria-label="Pause"]') as HTMLElement);
  page.querySelector<HTMLElement>('.goals')?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.panel')?.textContent ?? '').toContain('Reset on day 1: residents was 20');
});

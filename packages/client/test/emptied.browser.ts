import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import { die } from '@civilarium/sim-systems';
import type { Opening } from '@civilarium/runtime/messages';
import { IndexedDbShelf } from '../../runtime/indexed-db.ts';
import { makeSave } from '../../runtime/saves.ts';
import { App } from '../app.tsx';
import { audit } from './audit.ts';

// Civilarium 1.1 Task 3 (decision 3): with no one left, the island and the rival game both pause on a screen that
// shows the last year and offers an earlier save or the same island again, by keyboard and at 320 pixels.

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
afterEach(async () => {
  root?.unmount();
  root = null;
  document.body.replaceChildren();
  styles.remove();
  await browserPage.viewport(1280, 800);
});

/** A village whose residents all died on day 499, the last of crowding, saved on day 500. The sim's own death keeps the save whole. */
function emptied(rival: boolean): World {
  const world = createVillage('aurel', { rival });
  world.tick = firstTickOfDay(gameDay(499));
  const ids = world.citizens.map((c) => c.id);
  ids.forEach((id, i) => { die(world, id, i === ids.length - 1 ? 'water' : 'hazard'); });
  world.tick = tick(firstTickOfDay(gameDay(500)) + 1);
  return world;
}

async function open(world: World, opening?: Opening): Promise<HTMLElement> {
  const database = `emptied-${crypto.randomUUID()}`;
  await new IndexedDbShelf(database).apply({ save: { slot: 0, save: makeSave(world, 0) }, active: 0 });
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database, ...(opening ? { opening } : {}) }));
  await expect.poll(() => page.querySelector('.emptied') !== null ? 'shown' : page.textContent, { timeout: 10_000 }).toBe('shown');
  return page;
}

const named = (page: HTMLElement, name: RegExp) => [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => name.test(b.textContent));

for (const [game, rival] of [['island', false], ['rival game', true]] as const) {
  test(`the ${game} with no one left shows the last year, focused, and passes the audit`, { timeout: 30_000 }, async () => {
    const page = await open(emptied(rival), rival ? 'rival' : undefined);
    const screen = page.querySelector('.emptied');
    expect(document.activeElement?.textContent).toBe('No one is left on the island');
    expect(screen?.textContent).toContain('Day 500. The island is paused.');
    expect(screen?.textContent).toContain('died when the village had more people than its water could support.');
    expect(page.querySelectorAll('.emptied-stocks li')).toHaveLength(5);
    // An island game has no settlement to found.
    expect(named(page, /^Found the next settlement$/)).toBeUndefined();
    audit(page, `${game} emptied`);
  });
}

test('by keyboard, an earlier save opens the saves, and the same island again starts on day 1', { timeout: 30_000 }, async () => {
  const page = await open(emptied(false));
  await userEvent.tab();
  expect(document.activeElement?.textContent).toBe('Load a prior save');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.emptied')).toBeNull();
  await expect.poll(() => page.querySelector('.panel')?.textContent ?? '').toMatch(/Saves|save/);
  root?.unmount();
  document.body.replaceChildren();

  const again = await open(emptied(false));
  named(again, /^Start the same island again…$/)?.focus();
  await userEvent.keyboard('{Enter}');
  // Starting again asks first, focused on keeping the saves.
  await expect.poll(() => document.activeElement?.textContent).toBe('Keep them');
  await userEvent.tab({ shift: true });
  expect(document.activeElement?.textContent).toBe('Delete them and start again');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => again.querySelector('.strip')?.textContent ?? '', { timeout: 10_000 }).toMatch(/^Day\s*1(?!\d)/);
  expect(again.querySelector('.emptied')).toBeNull();
});

test('at 320 pixels the screen fits and scrolls within itself', { timeout: 30_000 }, async () => {
  await browserPage.viewport(320, 640);
  const page = await open(emptied(false));
  const box = page.querySelector('.emptied')?.getBoundingClientRect();
  expect(box && box.left >= 0 && box.right <= 320 && box.top >= 0 && box.bottom <= 640).toBe(true);
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  audit(page, 'emptied at 320 px');
});

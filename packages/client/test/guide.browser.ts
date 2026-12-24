import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { App } from '../app.tsx';
import { SETTINGS_KEY } from '../settings.ts';
import { audit } from './audit.ts';

// Civilarium 1.1 Task 5 (decision 5): on a new island the guided opening's prompts come in order, one at a time; they
// are reached by keyboard and heard by a screen reader; "Hide guidance" is remembered across sessions.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  localStorage.removeItem(SETTINGS_KEY);
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  await browserPage.viewport(1280, 800);
});
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); styles.remove(); localStorage.removeItem(SETTINGS_KEY); });

async function open(database: string): Promise<HTMLElement> {
  root?.unmount();
  document.body.replaceChildren();
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return page;
}
const guide = (page: HTMLElement) => page.querySelector('.guide p')?.textContent ?? '';
const named = (page: HTMLElement, name: string) => [...page.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === name);

test('the prompts come one at a time, in order, by keyboard, and a screen reader hears each', { timeout: 30_000 }, async () => {
  const database = `guide-${crypto.randomUUID()}`;
  const page = await open(database);
  await expect.poll(() => guide(page)).toMatch(/^Guide, 1 of 5\. Start here: select the farm, then open Elara’s card/);
  expect(page.querySelectorAll('.guide')).toHaveLength(1);
  expect(page.querySelector('.guide p')?.getAttribute('aria-live')).toBe('polite');
  audit(page, 'guide');
  // Drawn above the map, not under it: the guide is what is at its own centre.
  const box = page.querySelector('.guide')?.getBoundingClientRect();
  expect(box && page.querySelector('.guide')?.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2))).toBe(true);
  named(page, 'Got it')?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => guide(page)).toMatch(/^Guide, 2 of 5\. Food is the first limit/);
  // Focus stays on the button, so the next prompt is put aside the same way.
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => guide(page)).toMatch(/^Guide, 3 of 5\. Choose a research project/);
  // What was put aside stays put aside on this island.
  const again = await open(database);
  await expect.poll(() => guide(again)).toMatch(/^Guide, 3 of 5/);
});

test('"Hide guidance" is remembered across sessions, and Settings shows it again', { timeout: 30_000 }, async () => {
  const page = await open(`guide-${crypto.randomUUID()}`);
  await expect.poll(() => named(page, 'Hide guidance') !== undefined).toBe(true);
  named(page, 'Hide guidance')?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.guide')).toBeNull();

  const later = await open(`guide-${crypto.randomUUID()}`);
  await new Promise((done) => { setTimeout(done, 500); });
  expect(later.querySelector('.guide')).toBeNull();
  await userEvent.click([...later.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^\s*Settings/.test(b.textContent)) as HTMLElement);
  const box = [...later.querySelectorAll('label')].find((l) => l.textContent === 'Hide guidance')?.querySelector('input');
  expect(box?.checked).toBe(true);
  await userEvent.click(box as HTMLElement);
  // The guide waits while a panel is open, and comes back once Settings is closed.
  expect(later.querySelector('.guide')).toBeNull();
  await userEvent.click(later.querySelector('[aria-label="Close"]') as HTMLElement);
  await expect.poll(() => guide(later)).toMatch(/^Guide, 1 of 5/);
});

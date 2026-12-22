import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { PlaytestGate } from '../playtest-gate.tsx';
import { SUMMARY_KEY } from '../playtest.ts';
import { audit } from './audit.ts';

// Phase 6 Task 12: consent first; with it a summary is kept on this device; without it nothing is.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  localStorage.removeItem(SUMMARY_KEY);
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
});
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); styles.remove(); localStorage.removeItem(SUMMARY_KEY); });

const mount = (): HTMLElement => {
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(PlaytestGate, { database: `playtest-${crypto.randomUUID()}` }));
  return page;
};

test('consent comes first, focused, and the game waits for it', async () => {
  const page = mount();
  await expect.poll(() => page.querySelector('[role="dialog"]') !== null).toBe(true);
  expect(document.activeElement?.textContent).toBe('Record my session');
  expect(page.querySelector('.strip')).toBeNull();
  audit(page, 'consent');
});

test('with consent the summary is kept locally and can be exported from the Day panel', { timeout: 30_000 }, async () => {
  const page = mount();
  await expect.poll(() => document.activeElement?.textContent).toBe('Record my session');
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  await expect.poll(() => localStorage.getItem(SUMMARY_KEY)).not.toBeNull();
  // The key that gave consent is not play, so no input has been counted yet.
  expect(JSON.parse(localStorage.getItem(SUMMARY_KEY) ?? '{}')).toMatchObject({ version: 1, device: null, firstBuilding: null, branchesTried: 0, activeMinutes: 0 });
  const day = [...page.querySelectorAll<HTMLElement>('button')].find((b) => /^\s*Day/.test(b.textContent));
  day?.click();
  await expect.poll(() => [...page.querySelectorAll('button')].some((b) => b.textContent === 'Export the session summary')).toBe(true);
});

test('without consent nothing is kept and nothing can be exported', { timeout: 30_000 }, async () => {
  const page = mount();
  await expect.poll(() => page.querySelector('[role="dialog"]') !== null).toBe(true);
  [...page.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === 'Play without recording')?.click();
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  [...page.querySelectorAll<HTMLElement>('button')].find((b) => /^\s*Day/.test(b.textContent))?.click();
  await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Bookmark this moment');
  expect([...page.querySelectorAll('button')].some((b) => b.textContent === 'Export the session summary')).toBe(false);
  expect(localStorage.getItem(SUMMARY_KEY)).toBeNull();
});

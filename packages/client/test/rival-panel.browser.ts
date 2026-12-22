import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import type { Opening } from '@civilarium/runtime/messages';
import { App } from '../app.tsx';

// Phase 8 Task 7: the village upriver's panel, in a rival game only, reached and read by keyboard.

let root: Root | null = null;
let page: HTMLElement | null = null;
afterEach(() => { root?.unmount(); page?.remove(); root = null; page = null; });

async function open(opening?: Opening): Promise<HTMLElement> {
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `rival-${crypto.randomUUID()}`, ...(opening ? { opening } : {}) }));
  const shown = page;
  await expect.poll(() => shown.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  return shown;
}
const nameOf = (element: Element | null): string => element?.getAttribute('aria-label') ?? element?.textContent ?? '';
async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await userEvent.keyboard('{Tab}');
  }
  throw new Error(`Tab never reached ${String(name)}`);
}

test('an island game has no village upriver in the strip', async () => {
  const shown = await open();
  expect([...shown.querySelectorAll('.strip button')].some((b) => /Upriver/.test(b.textContent))).toBe(false);
});

test('in a rival game the strip opens the village upriver by keyboard, all in words, and Escape closes it', async () => {
  const shown = await open('rival');
  await tabTo(/^\s*Upriver/);
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => shown.querySelector('.panel h2')?.textContent).toBe('Village upriver');
  const text = shown.querySelector('.panel')?.textContent ?? '';
  expect(text).toContain('20 people live upriver. Their happiness is 1.00.');
  expect(text).toContain('The shared aquifer holds 6,000 of 8,000.');
  expect(text).toContain('You trust them 0.50. They trust you 0.50.');
  expect(text).toContain('No water review has been held yet.');
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => shown.querySelector('.panel h2')?.textContent ?? null).not.toBe('Village upriver');
});

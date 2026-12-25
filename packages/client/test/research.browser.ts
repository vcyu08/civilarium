import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { App } from '../app.tsx';
import { audit } from './audit.ts';

// 1.2 Task 1: the research panel grouped by era, the cheapest open discovery marked, a lighter Study button, and a
// shadow at the panel's edge while there is more to scroll. Audited wide and at 320 pixels.

let root: Root | null = null;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  await browserPage.viewport(1280, 800);
});
afterEach(async () => {
  root?.unmount();
  root = null;
  document.body.replaceChildren();
  styles.remove();
  await browserPage.viewport(1280, 800);
});

test('the research panel shows its eras, marks the cheapest open discovery and passes the audit at 320 pixels', { timeout: 60_000 }, async () => {
  const page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `research-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  const research = [...page.querySelectorAll<HTMLElement>('.strip button')].find((b) => /^Research/.test(b.textContent.trim()));
  if (!research) throw new Error('no Research button');
  await userEvent.click(research);
  await expect.poll(() => page.querySelector('.panel h2')?.textContent).toBe('Research');

  const panel = page.querySelector<HTMLElement>('.panel') as HTMLElement;
  expect([...panel.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Dawn', 'Settlement', 'Antiquity', 'Victories']);
  const marked = [...panel.querySelectorAll('.projects li.cheapest')];
  expect(marked).toHaveLength(1);
  expect(marked[0]?.textContent).toContain('Cheapest available');
  expect(marked[0]?.closest('section')?.getAttribute('aria-label')).toBe('Dawn');

  const study = [...panel.querySelectorAll<HTMLElement>('.projects button')];
  expect(study.length).toBeGreaterThan(0);
  for (const b of study) expect(getComputedStyle(b).backgroundColor, 'Study is an outlined button').toBe('rgba(0, 0, 0, 0)');
  expect(panel.scrollHeight, 'the list is long enough to scroll').toBeGreaterThan(panel.clientHeight);
  expect(getComputedStyle(panel).backgroundImage, 'an edge shadow shows there is more').toContain('gradient');

  audit(page, 'research panel');
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  expect(panel.scrollWidth, 'research panel scrolls sideways at 320').toBeLessThanOrEqual(panel.clientWidth + 1);
  audit(page, 'research panel at 320');
});

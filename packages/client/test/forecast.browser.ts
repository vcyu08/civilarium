import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { App } from '../app.tsx';

// Phase 7 Task 7: a forecast from a save, chosen, run, watched and canceled with the keyboard alone, in the real game
// with its real game and lab workers.

let root: Root;
let page: HTMLElement;
let styles: HTMLLinkElement;
beforeEach(async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles.onload = done; });
  document.head.append(styles);
  await ready;
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `forecast-${crypto.randomUUID()}` }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
});
afterEach(() => { root.unmount(); page.remove(); styles.remove(); });

const press = (keys: string) => userEvent.keyboard(keys);
/** A radio's name is its label's text; its group's is the legend. */
const nameOf = (element: Element | null): string =>
  element instanceof HTMLInputElement && element.type === 'radio'
    ? `${element.closest('fieldset')?.querySelector('legend')?.textContent ?? ''}: ${element.labels?.[0]?.textContent?.trim() ?? ''}`
    : element?.getAttribute('aria-label') ?? element?.textContent ?? '';
/**
 * WebKit follows Safari, which leaves radio buttons out of Tab unless full keyboard access is on; Option-Tab reaches
 * every control there, as a Safari keyboard user would press it.
 */
const TAB = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent) ? '{Alt>}{Tab}{/Alt}' : '{Tab}';
async function tabTo(name: RegExp): Promise<void> {
  for (let i = 0; i < 160; i += 1) {
    if (document.activeElement !== document.body && name.test(nameOf(document.activeElement))) return;
    await press(TAB);
  }
  throw new Error(`Tab never reached ${String(name)}`);
}
const forecast = (): string => page.querySelector('.forecast')?.textContent ?? '';

test('a forecast is chosen, run, watched and canceled by keyboard, and its whole pairs are reported', { timeout: 430_000 }, async () => {
  // Play until the first autosave, on day 31, so there is a save to forecast from.
  await tabTo(/^Play at 20/);
  await press('{Enter}');
  await expect.poll(() => Number(page.querySelector('.reading b')?.textContent), { timeout: 20_000 }).toBeGreaterThanOrEqual(32);
  await press(' ');
  await tabTo(/^\s*Day/);
  await press('{Enter}');
  await expect.poll(() => page.querySelector('.forecast-from') !== null, { timeout: 10_000 }).toBe(true);
  await tabTo(/^Forecast from Day 31/);
  await press('{Enter}');
  await expect.poll(forecast).toContain('Forecast from Day 31');

  // Only the exact presets can be chosen; the rest are listed with the reason.
  const options = [...page.querySelectorAll<HTMLInputElement>('.forecast-form input[type="radio"]')];
  expect(options.filter((o) => o.disabled).map((o) => o.labels?.[0]?.textContent?.trim())).toEqual([
    '1,000: needs the approximate model, not yet calibrated', '10,000: needs the approximate model, not yet calibrated',
    '50 years: needs the approximate model, not yet calibrated', '100 years: needs the approximate model, not yet calibrated',
    '500 years: needs the approximate model, not yet calibrated',
  ]);

  // Compare with the next plan down the list: Tab reaches the group's chosen radio, and an arrow key moves the choice.
  await tabTo(/^Compare with: /);
  await press('{ArrowDown}');
  await expect.poll(() => page.querySelector<HTMLInputElement>('.forecast-form fieldset:nth-of-type(2) input:checked')?.value).toBe('farm-first');
  await tabTo(/^Run the forecast$/);
  await press('{Enter}');
  await expect.poll(forecast, { timeout: 10_000 }).toMatch(/Forecasting: \d+ of 100 paths/);
  // Canceled at once: the lab stops at its next chunk boundary, which may come before any path has finished. A chunk is
  // ten paths under both plans, about 45 seconds on this Mac; on CI the first took longer than 170 (Phase 9 Task 11).
  await tabTo(/^Cancel the forecast$/);
  await press('{Enter}');
  await expect.poll(forecast, { timeout: 400_000 }).toMatch(/Canceled|canceled before any path/);
  const text = forecast();
  if (text.includes('canceled before any path finished')) {
    expect(page.querySelector('.forecast table')).toBeNull();
    return;
  }
  const done = Number(/Canceled: (\d+) of 100/.exec(text)?.[1]);
  expect(done % 10).toBe(0);
  expect(text).toContain(`Hold course against Farm first: ${done} paths over 10 years from Day 31`);
  expect(text).toContain(`${(100 - done) * 2} trials not run`);
  expect([...page.querySelectorAll('.forecast table caption')].map((c) => c.textContent)).toEqual([
    'Hold course at the horizon, across paths', 'Farm first at the horizon, across paths',
    `Farm first less Hold course, trial by trial on the same weather and events (${done} pairs).`,
  ]);
});

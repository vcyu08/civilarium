import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { page as browserPage, userEvent } from 'vitest/browser';
import { App } from '../app.tsx';
import { SETTINGS_KEY } from '../settings.ts';
import { audit } from './audit.ts';

// Phase 9 Task 5 (decision 4): every keyboard action can be remapped, and a refused key says why; high contrast passes
// the audit at 7:1 for text and outlines; reduced motion follows the system unless the player chooses.

let root: Root | null = null;
let page: HTMLElement | null = null;
let styles: HTMLLinkElement | null = null;
beforeEach(() => { localStorage.removeItem(SETTINGS_KEY); });
afterEach(async () => {
  root?.unmount(); page?.remove(); styles?.remove(); root = null; page = null; styles = null;
  localStorage.removeItem(SETTINGS_KEY);
  document.documentElement.classList.remove('contrast-high');
  await browserPage.viewport(1280, 800);
});

function mount(database: string): HTMLElement {
  root?.unmount();
  page?.remove();
  page = document.createElement('div');
  page.id = 'app';
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database }));
  return page;
}
const named = (shown: HTMLElement, name: RegExp) =>
  [...shown.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
const press = async (shown: HTMLElement, name: RegExp) => {
  await expect.poll(() => named(shown, name) !== undefined, { timeout: 10_000 }).toBe(true);
  await userEvent.click(named(shown, name) as HTMLElement);
};
const keyOf = (shown: HTMLElement, action: string) =>
  [...shown.querySelectorAll('.keys li')].find((li) => li.textContent.startsWith(`${action}:`))?.querySelector('b')?.textContent;
const playing = (shown: HTMLElement) => shown.querySelector('[aria-label="Pause"]')?.getAttribute('aria-pressed') === 'false';

test('pause moves to P by keyboard; Space then does nothing, P plays and pauses, and the choice is kept', { timeout: 30_000 }, async () => {
  const database = `settings-${crypto.randomUUID()}`;
  let shown = mount(database);
  await press(shown, /Settings\s*sound/);
  expect(keyOf(shown, 'Pause and play')).toBe('Space');
  named(shown, /^Change the key for Pause and play$/)?.focus();
  await userEvent.keyboard('{Enter}');
  await expect.poll(() => document.activeElement?.getAttribute('aria-label')).toBe('Press a key for Pause and play');
  await userEvent.keyboard('p');
  await expect.poll(() => keyOf(shown, 'Pause and play')).toBe('P');
  // The key it had is free, and does nothing now.
  (document.activeElement as HTMLElement | null)?.blur();
  await userEvent.keyboard(' ');
  expect(playing(shown)).toBe(false);
  await userEvent.keyboard('p');
  await expect.poll(() => playing(shown)).toBe(true);
  await userEvent.keyboard('P');
  await expect.poll(() => playing(shown)).toBe(false);

  shown = mount(database);
  await press(shown, /Settings\s*sound/);
  expect(keyOf(shown, 'Pause and play')).toBe('P');
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')).toMatchObject({ keys: { pause: 'p' } });
});

test('a key another action holds is refused with which; Tab moves on and changes nothing; the usual keys come back', { timeout: 30_000 }, async () => {
  const shown = mount(`settings-${crypto.randomUUID()}`);
  await press(shown, /Settings\s*sound/);
  await press(shown, /^Change the key for Confirm$/);
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => shown.querySelector('.keys [role="alert"]')?.textContent).toBe('Escape already cancels and closes. Give that another key first.');
  expect(keyOf(shown, 'Confirm')).toBe('Enter');
  // Still waiting: the refusal does not end the change. Tab does, and leaves the key as it was.
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Press a key for Confirm');
  await userEvent.keyboard('{Tab}');
  expect(document.activeElement?.getAttribute('aria-label')).toBe('Change the key for Cancel and close');
  expect(named(shown, /^Change the key for Confirm$/)?.getAttribute('aria-pressed')).toBe('false');
  await press(shown, /^Change the key for Next cell in the list$/);
  await userEvent.keyboard('j');
  await expect.poll(() => keyOf(shown, 'Next cell in the list')).toBe('J');
  await press(shown, /^Put back the usual keys$/);
  expect(keyOf(shown, 'Next cell in the list')).toBe('Down arrow');
});

test('the list of cells moves with the keys chosen for it', { timeout: 30_000 }, async () => {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    version: 1, sound: { muted: false, music: 30, ambience: 60 }, contrast: 'standard', motion: 'system',
    keys: { pause: ' ', confirm: 'Enter', cancel: 'Escape', cellNext: 'j', cellPrevious: 'k', cellPageDown: 'PageDown', cellPageUp: 'PageUp', cellFirst: 'Home', cellLast: 'End' },
  }));
  const shown = mount(`settings-${crypto.randomUUID()}`);
  await press(shown, /^List of cells$/);
  await expect.poll(() => document.activeElement?.getAttribute('role')).toBe('listbox');
  const selected = () => shown.querySelector('[role="listbox"] [aria-selected="true"]')?.id;
  const first = selected();
  await userEvent.keyboard('j');
  await expect.poll(selected).not.toBe(first);
  await userEvent.keyboard('k');
  await expect.poll(selected).toBe(first);
  // The arrows are no one's now.
  await userEvent.keyboard('{ArrowDown}');
  expect(selected()).toBe(first);
});

test('motion follows the system until the player chooses', { timeout: 30_000 }, async () => {
  const shown = mount(`settings-${crypto.randomUUID()}`);
  await press(shown, /Settings\s*sound/);
  const system = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
  const motion = () => shown.querySelector('.map')?.getAttribute('data-motion');
  expect(motion()).toBe(system);
  expect(shown.textContent).toContain(`Follow the system (now: ${system})`);
  await userEvent.click([...shown.querySelectorAll('label')].find((l) => l.textContent === 'Reduce motion') as HTMLElement);
  await expect.poll(motion).toBe('reduced');
  await userEvent.click([...shown.querySelectorAll('label')].find((l) => l.textContent === 'Full motion') as HTMLElement);
  await expect.poll(motion).toBe('full');
});

test('high contrast passes at 7:1 for every text and every outline, wide and at 320 pixels', { timeout: 60_000 }, async () => {
  styles = document.createElement('link');
  styles.rel = 'stylesheet';
  styles.href = new URL('../app.css', import.meta.url).href;
  const ready = new Promise((done) => { styles?.addEventListener('load', done); });
  document.head.append(styles);
  await ready;
  const shown = mount(`settings-${crypto.randomUUID()}`);
  await press(shown, /Settings\s*sound/);
  // The standard look does not try for this: the strip's readings are set apart by their underline only.
  expect(() => { audit(shown, 'standard', { highContrast: true }); }).toThrow(/outline: Day/);
  await userEvent.click([...shown.querySelectorAll('label')].find((l) => l.textContent === 'High contrast') as HTMLElement);
  await expect.poll(() => document.documentElement.classList.contains('contrast-high')).toBe(true);
  audit(shown, 'high contrast, settings', { highContrast: true });
  await press(shown, /^\s*Day/);
  await expect.poll(() => shown.querySelectorAll('.saves .open').length, { timeout: 10_000 }).toBeGreaterThan(0);
  audit(shown, 'high contrast, saves', { highContrast: true });
  await browserPage.viewport(320, 640);
  await expect.poll(() => window.innerWidth).toBe(320);
  audit(shown, 'high contrast, saves at 320', { highContrast: true });
  expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null')).toMatchObject({ contrast: 'high' });
});

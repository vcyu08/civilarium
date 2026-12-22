import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import { userEvent } from 'vitest/browser';
import { App } from '../app.tsx';

// The greybox build end to end: a new island opened with ?greybox builds a path and a school by itself, and Elara
// is at school after the first month close without the player doing anything but play.

let root: Root | null = null;
const before = location.href;
afterEach(() => { root?.unmount(); root = null; document.body.replaceChildren(); history.replaceState(null, '', before); });

test('a passive greybox player sees Elara leave the farm for the school', { timeout: 150_000 }, async () => {
  history.replaceState(null, '', '?greybox');
  const page = document.createElement('div');
  document.body.append(page);
  root = createRoot(page);
  root.render(createElement(App, { database: `greybox-${crypto.randomUUID()}`, opening: 'greybox' }));
  await expect.poll(() => page.querySelector('.strip') !== null, { timeout: 10_000 }).toBe(true);
  const button = (name: RegExp): HTMLElement => {
    const found = [...page.querySelectorAll<HTMLElement>('button')].find((b) => name.test(b.getAttribute('aria-label') ?? b.textContent));
    if (!found) throw new Error(`no button ${String(name)}`);
    return found;
  };
  const day = (): number => Number(page.querySelector('.reading b')?.textContent);
  const option = (name: RegExp): HTMLElement | undefined =>
    [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => name.test(o.textContent));
  const atFarm = async (): Promise<string[]> => {
    // The button toggles the list, so open it only when it is not showing.
    if (!option(/: Farm$/)) await userEvent.click(button(/^List of cells$/));
    const farm = option(/: Farm$/);
    if (!farm) throw new Error('no farm in the list');
    await userEvent.click(farm);
    return [...page.querySelectorAll('.people button')].map((b) => b.textContent);
  };
  // The client queues the school once it sees the path finished, so on a slow machine the school can stand after
  // day 30 and Elara moves at the next month close instead. The day itself is pinned in greybox.test.ts. Play is at
  // 5x, not 20x: a game day then lasts 200 ms, so a slow machine (CI under xvfb) sees the path finish in time.
  for (const after of [32, 62]) {
    await userEvent.click(button(/^Play at 5 times speed$/));
    await expect.poll(day, { timeout: 45_000 }).toBeGreaterThanOrEqual(after);
    await userEvent.click(button(/^Pause$/));
    if (!(await atFarm()).includes('Elara')) break;
  }
  expect(await atFarm()).not.toContain('Elara');
  const school = [...page.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => /: School$/.test(o.textContent));
  if (!school) throw new Error('no school in the list');
  await userEvent.click(school);
  await userEvent.click(button(/^Elara$/));
  expect(page.querySelector('.panel')?.textContent).toContain('Left the farm to study at the school');
});

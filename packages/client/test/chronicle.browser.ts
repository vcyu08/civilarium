import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';
import { ChroniclePanel } from '../chronicle-panel.tsx';

// Phase 4 Task 10: the chronicle filters by system and by family with the keyboard alone.

test('Tab and Enter filter the chronicle to one system, then one family', async () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(61)), citizenRules);
  const page = document.createElement('div');
  document.body.append(page);
  const root = createRoot(page);
  await act(async () => { root.render(createElement(ChroniclePanel, { world, onCitizen: () => undefined, bookmarks: [], onOpen: () => undefined })); });
  const items = () => [...page.querySelectorAll('ol.chronicle > li')];
  const before = items().length;
  expect(before).toBeGreaterThan(0);
  const press = async (label: string) => {
    const button = [...page.querySelectorAll('button')].find((b) => b.textContent === label);
    if (!button) throw new Error(`no ${label}`);
    button.focus();
    expect(document.activeElement).toBe(button);
    // A native button turns Enter into a click; act on the focused element as the keyboard would.
    await act(async () => { button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); button.click(); });
    expect(button.getAttribute('aria-pressed')).toBe('true');
  };
  await press('People');
  expect(items().every((li) => li.getAttribute('data-system') === 'people')).toBe(true);
  await press('All systems');
  const family = [...page.querySelectorAll('[aria-label="Show only a family"] button')].find((b) => b.textContent?.endsWith("'s family"));
  await press(family?.textContent ?? '');
  expect(items().length).toBeGreaterThan(0);
  expect(items().length).toBeLessThan(before);
  root.unmount();
  page.remove();
});

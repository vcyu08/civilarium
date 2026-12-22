import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test } from 'vitest';
import type { ForecastRun } from '@civilarium/runtime/messages';
import { forecastFile, parseForecastFile } from '@civilarium/runtime/messages';
import { ForecastView } from '../forecast-view.tsx';

// Phase 7 Task 10: the report's export hands over the run it shows, as a file that parses back to the same run.

const page = document.createElement('div');
afterEach(() => { page.replaceChildren(); page.remove(); });

test('Export the forecast hands over the run on screen, which parses back unchanged', async () => {
  const run: ForecastRun = {
    jobId: 1, place: { branchId: 'main', slot: 100 }, forecastNumber: 3, seed: 'forecast:ab:3', method: 'exact', rulesVersion: 'phase-6.1',
    plans: [{ name: 'hold-course', hash: 'h' }], paths: 2, years: 10, until: 15_720 as never, done: 2, canceledTrials: 0, elapsedMs: 1200,
    outcomes: [0, 1].map((index) => ({ index, plan: 0, food: 1000, water: 1000, timber: 1, population: 20 + index, knowledge: 5, missedFood: 0, extinct: false })),
  };
  document.body.append(page);
  const exported: ForecastRun[] = [];
  createRoot(page).render(createElement(ForecastView, {
    from: 'Day 330', progress: { done: 2, total: 2 }, run, onStart: () => undefined, onCancel: () => undefined, onExport: (r: ForecastRun) => { exported.push(r); },
  }));
  await expect.poll(() => [...page.querySelectorAll('button')].some((b) => b.textContent === 'Export the forecast')).toBe(true);
  [...page.querySelectorAll('button')].find((b) => b.textContent === 'Export the forecast')?.click();
  expect(exported).toEqual([run]);
  const parsed = parseForecastFile(forecastFile(run, 'Day 330').text);
  expect(parsed).toEqual({ ok: true, run, from: 'Day 330' });
});

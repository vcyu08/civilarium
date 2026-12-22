import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { isGreybox } from './greybox.ts';
import { isPlaytest } from './playtest.ts';
import { PlaytestGate } from './playtest-gate.tsx';
import { activeProfile } from './profile.ts';

/** Chromium's heap reading; other browsers have none (TDD section 10). */
interface HeapReading { readonly memory?: { readonly usedJSHeapSize: number } }
if (activeProfile) {
  const profile = activeProfile;
  setInterval(() => {
    const used = (performance as Performance & HeapReading).memory?.usedJSHeapSize;
    if (used !== undefined) profile.memory(used);
  }, 1000);
}

const root = document.getElementById('app');
if (!root) throw new Error('the page has no #app');
// The greybox build keeps its saves apart from any other game in this browser.
// The playtest keeps its saves apart too, and asks for consent before anything else (Phase 6 Task 12).
createRoot(root).render(
  isGreybox(location.search) ? <App database="civilarium-greybox" opening="greybox" />
    : isPlaytest(location.search) ? <PlaytestGate database="civilarium-playtest" />
      : <App />,
);

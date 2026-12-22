import { createRoot } from 'react-dom/client';
import { isPlaytest } from './playtest.ts';
import { PlaytestGate } from './playtest-gate.tsx';
import { applyContrast, loadSettings } from './settings.ts';
import { activeProfile } from './profile.ts';
import { Shell } from './start-screen.tsx';

/** Chromium's heap reading; other browsers have none (TDD section 10). */
interface HeapReading { readonly memory?: { readonly usedJSHeapSize: number } }
if (activeProfile) {
  const profile = activeProfile;
  setInterval(() => {
    const used = (performance as Performance & HeapReading).memory?.usedJSHeapSize;
    if (used !== undefined) profile.memory(used);
  }, 1000);
}

// Phase 9 Task 5: high contrast applies from the first screen.
applyContrast(loadSettings(localStorage).contrast);
const root = document.getElementById('app');
if (!root) throw new Error('the page has no #app');
// The playtest keeps its saves apart, and asks for consent before anything else (Phase 6 Task 12). Otherwise the
// new-game screen comes first (Phase 9 Task 1), which replaced the ?greybox and ?rival routes.
createRoot(root).render(isPlaytest(location.search) ? <PlaytestGate database="civilarium-playtest" /> : <Shell />);

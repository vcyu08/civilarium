import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';
import desktop from './vitest.browser.config.ts';

// Phase 9 Task 11: the same suite under touch emulation in Chromium: touch events and a coarse pointer. Not phone mode
// (isMobile): it zooms the test runner's own page, which has no viewport meta, around the game's frame, and clicks land
// "outside of the viewport". The built game itself was tapped through as a phone at 320 and 390 pixels instead. The
// real touch device run is the designer's (docs/Civilarium_Touch_Profile_Sheet.md).
const touch = { browser: 'chromium' as const, name: 'touch', provider: playwright({ contextOptions: { hasTouch: true } }) };

export default defineConfig({
  ...desktop,
  test: { ...desktop.test, browser: { ...desktop.test?.browser, enabled: true, instances: [touch] } },
});

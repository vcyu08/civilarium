import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// Headless Firefox cannot start WebGL on a Linux machine without a graphics card, so CI gives it a window on a virtual
// display (xvfb-run), and the preference lets it use software graphics there. On CI, Firefox also kept sound suspended
// after the click on Play (Phase 9 Task 11): its autoplay blocking is turned off here, and CI gives it a silent sound
// device (ci.yml), which Chromium and WebKit do without.
const firefox = {
  browser: 'firefox' as const,
  headless: process.env['CI'] === undefined,
  provider: playwright({
    launchOptions: {
      firefoxUserPrefs: { 'webgl.force-enabled': true, 'media.autoplay.default': 0, 'media.autoplay.block-webaudio': false },
    },
  }),
};

// TDD section 03: the simulation must agree on V8, SpiderMonkey and JavaScriptCore.
export default defineConfig({
  // Lets Vite find React and Three.js before the first test. Finding them later reloads the page in the middle of one.
  optimizeDeps: { entries: ['packages/client/main.tsx', 'packages/client/test/*.browser.ts'] },
  test: {
    include: ['packages/{contracts,content,sim-core,sim-systems,lab,runtime}/test/**/*.test.ts', 'packages/{runtime,client}/test/**/*.browser.ts'],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'chromium' }, firefox, { browser: 'webkit' }],
    },
  },
});

import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

// TDD section 03: the simulation must agree on V8, SpiderMonkey and JavaScriptCore.
export default defineConfig({
  test: {
    include: ['packages/{contracts,content,sim-core,runtime}/test/**/*.test.ts', 'packages/{runtime,client}/test/**/*.browser.ts'],
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'chromium' }, { browser: 'firefox' }, { browser: 'webkit' }],
    },
  },
});

import { defineConfig } from 'vite';
import { serviceWorker } from './tools/offline/sw-plugin.ts';

// The client's build (pnpm dev, pnpm build). Phase 9 Task 7: the build writes the offline service worker.
export default defineConfig({
  root: 'packages/client',
  build: { outDir: 'dist', emptyOutDir: true },
  plugins: [serviceWorker()],
});

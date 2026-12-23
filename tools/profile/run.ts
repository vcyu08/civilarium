import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { profileArgs, profileFile } from './args.ts';

// Phase 5 Task 10, TDD section 10: profile a session on this Mac and log it locally, in profiles/.
//   pnpm perf:client [speed=1|5|20] [minutes=15] [island|rival] [--headed] [--url=...]
// Phase 9 Task 9: by default against the built game, as a player gets it: pnpm build, then
// pnpm exec vite preview --host 127.0.0.1 (port 4173). --url=http://127.0.0.1:5173/ profiles the development server.
// A new browser profile starts a new game each time.

const args = profileArgs(process.argv.slice(2));
const { speed, minutes, game, headed } = args;
const title = game === 'rival' ? /^With a rival upriver/ : /^Aurel island/;

// Phase 9 Task 9: headless Chromium draws with SwiftShader, in software, unless told to use this Mac's own GPU.
const gpu = process.platform === 'darwin' ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] : [];
const browser = await chromium.launch({ headless: !headed, args: ['--enable-precise-memory-info', ...gpu] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const notes: string[] = [];
let loads = 0;
page.on('load', () => { loads += 1; });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') notes.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => { notes.push(`pageerror: ${e.message.slice(0, 200)}`); });
page.on('crash', () => { notes.push('crash'); });
await page.goto(`${args.url}?profile`);
// Phase 9 Task 1: the new-game screen comes first.
await page.getByRole('button', { name: title }).click({ timeout: 60_000 });
const play = page.getByRole('button', { name: `Play at ${speed} times speed` });
await play.click({ timeout: 60_000 });
// The page's own code, as text: this script is typed for Node, without the browser's names.
const renderer = await page.evaluate<string>(`(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
})()`);
// GDD section 02 pauses the island at its first shortage, and a rival game holds at each year's water review (Phase 8
// decision 4). The profile is of a game being played, so play resumes, which keeps last year's water choice.
const ends = Date.now() + minutes * 60_000;
let resumed = 0;
while (Date.now() < ends) {
  await page.waitForTimeout(Math.min(5000, Math.max(0, ends - Date.now())));
  if (Date.now() < ends && (await play.getAttribute('aria-pressed')) !== 'true') {
    await play.click();
    resumed += 1;
  }
}
const summary = await page.evaluate<unknown>('window.civilariumProfile()');
const day = await page.evaluate<string>(`(document.querySelector('.top-strip, header')?.textContent ?? '').slice(0, 120)`);
await browser.close();

const log = { when: new Date().toISOString(), game, speed, minutes, headed, url: args.url, renderer, strip: day, loads, resumed, notes: notes.slice(0, 40), summary };
mkdirSync('profiles', { recursive: true });
const file = profileFile(args);
writeFileSync(file, `${JSON.stringify(log, null, 2)}\n`);
console.log(file);
console.log(JSON.stringify(log, null, 2));

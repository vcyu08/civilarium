import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

// Phase 5 Task 10, TDD section 10: profile a session on this Mac and log it locally, in profiles/.
//   pnpm perf:client [speed=1|5|20] [minutes=15] [--headed]
// Needs the development server (pnpm dev) at 127.0.0.1:5173. A new browser profile starts a new game each time.

const [speedArg = '1', minutesArg = '15'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const speed = Number(speedArg);
const minutes = Number(minutesArg);
const headed = process.argv.includes('--headed');
if (![1, 5, 20].includes(speed) || !(minutes > 0)) throw new Error('usage: run.ts [1|5|20] [minutes] [--headed]');

const browser = await chromium.launch({ headless: !headed, args: ['--enable-precise-memory-info'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const notes: string[] = [];
let loads = 0;
page.on('load', () => { loads += 1; });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') notes.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
page.on('pageerror', (e) => { notes.push(`pageerror: ${e.message.slice(0, 200)}`); });
page.on('crash', () => { notes.push('crash'); });
await page.goto('http://127.0.0.1:5173/?profile');
// Phase 9 Task 1: the new-game screen comes first.
await page.getByRole('button', { name: /^Aurel island/ }).click({ timeout: 60_000 });
const play = page.getByRole('button', { name: `Play at ${speed} times speed` });
await play.click({ timeout: 60_000 });
// The page's own code, as text: this script is typed for Node, without the browser's names.
const renderer = await page.evaluate<string>(`(() => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown';
})()`);
// GDD section 02 pauses the island at its first shortage. The profile is of a game being played, so play resumes.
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

const log = { when: new Date().toISOString(), speed, minutes, headed, renderer, strip: day, loads, resumed, notes: notes.slice(0, 40), summary };
mkdirSync('profiles', { recursive: true });
const file = `profiles/client-${speed}x-${minutes}m${headed ? '-headed' : ''}.json`;
writeFileSync(file, `${JSON.stringify(log, null, 2)}\n`);
console.log(file);
console.log(JSON.stringify(log, null, 2));

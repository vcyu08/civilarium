import { expect, test } from 'vitest';
import { profileArgs, profileFile } from '../profile/args.ts';

// Phase 9 Task 9 (decision 6): the profile runs on the island or the rival game, at 1x or 20x, against the built game
// served locally (pnpm build, then vite preview), and logs to profiles/.

test('the defaults are the island at 1x for 15 minutes, headless, against the built game', () => {
  expect(profileArgs([])).toEqual({ speed: 1, minutes: 15, game: 'island', headed: false, url: 'http://127.0.0.1:4173/' });
});

test('speed, minutes, game, a window and another address can each be given', () => {
  expect(profileArgs(['20', '2', 'rival', '--headed', '--url=http://127.0.0.1:5173/'])).toEqual({
    speed: 20, minutes: 2, game: 'rival', headed: true, url: 'http://127.0.0.1:5173/',
  });
});

test('anything else is refused with the usage', () => {
  for (const bad of [['3'], ['1', '0'], ['1', '15', 'campaign'], ['--fast']]) expect(() => profileArgs(bad)).toThrow(/usage/);
});

test('each run has its own file: game, speed and minutes', () => {
  expect(profileFile(profileArgs(['20', '15', 'rival']))).toBe('profiles/client-rival-20x-15m.json');
  expect(profileFile(profileArgs(['1', '15', 'island', '--headed']))).toBe('profiles/client-island-1x-15m-headed.json');
});

// Phase 9 Task 9 (decision 6): what a profile run plays, for how long, and where it finds the game.

export type ProfiledGame = 'island' | 'rival';

export interface ProfileArgs {
  readonly speed: 1 | 5 | 20;
  readonly minutes: number;
  readonly game: ProfiledGame;
  readonly headed: boolean;
  readonly url: string;
}

const USAGE = 'usage: run.ts [1|5|20] [minutes] [island|rival] [--headed] [--url=http://127.0.0.1:4173/]';

/** By default, the built game as `vite preview` serves it, so React and the scene run as a player gets them. */
export function profileArgs(argv: readonly string[]): ProfileArgs {
  const flags = argv.filter((a) => a.startsWith('--'));
  const [speedArg = '1', minutesArg = '15', game = 'island', ...rest] = argv.filter((a) => !a.startsWith('--'));
  const speed = Number(speedArg);
  const minutes = Number(minutesArg);
  const url = flags.find((f) => f.startsWith('--url='))?.slice('--url='.length) ?? 'http://127.0.0.1:4173/';
  const known = flags.every((f) => f === '--headed' || f.startsWith('--url='));
  if ((speed !== 1 && speed !== 5 && speed !== 20) || !(minutes > 0) || (game !== 'island' && game !== 'rival') || rest.length > 0 || !known) {
    throw new Error(USAGE);
  }
  return { speed, minutes, game, headed: flags.includes('--headed'), url };
}

export const profileFile = ({ game, speed, minutes, headed }: ProfileArgs): string =>
  `profiles/client-${game}-${speed}x-${minutes}m${headed ? '-headed' : ''}.json`;

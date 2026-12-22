import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { Opening } from '@civilarium/runtime/messages';
import { App } from './app.tsx';

// Phase 9 Task 1 (decision 9): the new-game screen. Each kind of game keeps its own saves, so choosing one again
// continues it; starting it over is the saves panel's business, as before.

export interface Game {
  readonly kind: 'island' | 'rival' | 'campaign';
  readonly title: string;
  readonly line: string;
  readonly database: string;
  readonly opening?: Opening;
}

export const GAMES: readonly Game[] = [
  // The island keeps the database it has always used, so every save made so far is still found.
  { kind: 'island', title: 'Aurel island', line: 'Twenty settlers, one island, three eras. A scenario of 20 to 30 minutes.', database: 'civilarium' },
  { kind: 'rival', title: 'With a rival upriver', line: 'Share the aquifer with a village that learns. Each year you both choose to conserve or extract.', database: 'civilarium-rival', opening: 'rival' },
  // PHASE-9 Task 2: for now a campaign's first settlement is an island game in the campaign's own saves.
  { kind: 'campaign', title: 'A campaign', line: 'Settle the island, and when a settlement ends, land again among its ruins and records.', database: 'civilarium-campaign' },
];

export function StartScreen({ last, onChoose }: { readonly last: number; readonly onChoose: (index: number) => void }) {
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { list.current?.querySelectorAll('button')[last]?.focus(); }, [last]);
  // The choices are one group: the arrow keys move between them, Tab leaves it.
  const onKeyDown = (event: KeyboardEvent): void => {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const all = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = all.findIndex((b) => b === document.activeElement);
    all[(at + step + all.length) % all.length]?.focus();
  };
  return (
    <main className="start">
      <h1>Civilarium</h1>
      <p>Choose a game. A game you have played before continues where you left it.</p>
      <div ref={list} className="games" role="group" aria-label="Games" onKeyDown={onKeyDown}>
        {GAMES.map((game, i) => (
          <button key={game.kind} type="button" className="game" onClick={() => { onChoose(i); }}>
            <b>{game.title}</b>
            <span>{game.line}</span>
          </button>
        ))}
      </div>
    </main>
  );
}

/** The start screen, then the chosen game; leaving a game returns here with it focused. */
export function Shell({ databaseFor = (name: string) => name }: { readonly databaseFor?: (name: string) => string }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [last, setLast] = useState(0);
  const game = chosen === null ? undefined : GAMES[chosen];
  if (!game) return <StartScreen last={last} onChoose={(i) => { setLast(i); setChosen(i); }} />;
  return (
    <App
      key={game.kind} database={databaseFor(game.database)} {...(game.opening ? { opening: game.opening } : {})}
      onLeave={() => { setChosen(null); }}
    />
  );
}

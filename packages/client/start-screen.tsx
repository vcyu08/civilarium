import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { dayOfTick } from '@civilarium/contracts';
import type { KeyboardEvent } from 'react';
import { readSettlement } from '@civilarium/runtime/messages';
import type { Opening } from '@civilarium/runtime/messages';
import { App } from './app.tsx';
import { Button } from './button.tsx';
import { actionOf } from './key-map.ts';
import { GamePicture } from './game-picture.tsx';
import { KnownLimits } from './known-limits-view.tsx';
import { loadSettings } from './settings.ts';
import { CAMPAIGN_DATABASE, CAMPAIGN_RECORD_KEY, currentSettlement, foundNext, loadCampaign, saveCampaign } from './campaign.ts';
import type { CampaignRecord } from './campaign.ts';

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
  // Phase 9 Task 2: the campaign's first settlement; the record names the databases of those after it.
  { kind: 'campaign', title: 'A campaign', line: 'Settle the island, and when a settlement ends, land again among its ruins and records.', database: CAMPAIGN_DATABASE },
];

/** Each game's own database names, unless a test gives its own. */
const same = (name: string): string => name;

/** 1.2 Task 2: where a game's saves are kept now: for a campaign, its current settlement's database. */
function savesOf(game: Game, databaseFor: (name: string) => string): string {
  if (game.kind !== 'campaign') return databaseFor(game.database);
  const record = loadCampaign(localStorage, databaseFor(CAMPAIGN_RECORD_KEY));
  return databaseFor(record ? currentSettlement(record).database : game.database);
}

export function StartScreen({ last, onChoose, databaseFor = same }: {
  readonly last: number; readonly onChoose: (index: number) => void; readonly databaseFor?: (name: string) => string;
}) {
  const list = useRef<HTMLDivElement>(null);
  // 1.2 Task 2: the day each game was saved on, read as its game would open it; a game never saved shows none.
  const [days, setDays] = useState<readonly (number | null)[]>([]);
  useEffect(() => {
    let live = true;
    void Promise.all(GAMES.map(async (game) => {
      const read = await readSettlement(savesOf(game, databaseFor));
      return read.ok ? Number(dayOfTick(read.world.tick)) : null;
    })).then((found) => { if (live) setDays(found); });
    return () => { live = false; };
  }, [databaseFor]);
  useLayoutEffect(() => { list.current?.querySelectorAll('button')[last]?.focus(); }, [last]);
  // The choices are one group: the keys the player chose for the list of cells move between them (Phase 9 Task 5,
  // decision 4: every keyboard action can be remapped), and Tab leaves it.
  const [keys] = useState(() => loadSettings(localStorage).keys);
  const onKeyDown = (event: KeyboardEvent): void => {
    const action = actionOf(keys, event);
    const all = [...(list.current?.querySelectorAll('button') ?? [])];
    const at = all.findIndex((b) => b === document.activeElement);
    const to = action === 'cellNext' ? (at + 1) % all.length : action === 'cellPrevious' ? (at - 1 + all.length) % all.length
      : action === 'cellFirst' ? 0 : action === 'cellLast' ? all.length - 1 : null;
    if (to === null) return;
    event.preventDefault();
    all[to]?.focus();
  };
  return (
    <main className="start">
      <h1>Civilarium</h1>
      <p>Choose a game. A game you have played before continues where you left it.</p>
      <div ref={list} className="games" role="group" aria-label="Games" onKeyDown={onKeyDown}>
        {GAMES.map((game, i) => (
          <button key={game.kind} type="button" className="game" onClick={() => { onChoose(i); }}>
            <GamePicture kind={game.kind} />
            <span className="game-words">
              <b>{game.title}</b>
              <span>{game.line}</span>
              {days[i] != null && <span className="saved">Saved on day {days[i]}.</span>}
            </span>
          </button>
        ))}
      </div>
      <KnownLimits />
    </main>
  );
}

/** The start screen, then the chosen game; leaving a game returns here with it focused. */
export function Shell({ databaseFor = same }: { readonly databaseFor?: (name: string) => string }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [last, setLast] = useState(0);
  const game = chosen === null ? undefined : GAMES[chosen];
  if (!game) return <StartScreen last={last} databaseFor={databaseFor} onChoose={(i) => { setLast(i); setChosen(i); }} />;
  if (game.kind === 'campaign') return <CampaignGame databaseFor={databaseFor} onLeave={() => { setChosen(null); }} />;
  return (
    <App
      key={game.kind} database={databaseFor(game.database)} {...(game.opening ? { opening: game.opening } : {})}
      onLeave={() => { setChosen(null); }}
    />
  );
}

/**
 * Phase 9 Task 2 (decision 1): the campaign plays its last settlement. Founding the next one writes the record first,
 * then opens the new settlement in its own database, which starts a new island because nothing is saved there yet.
 */
function CampaignGame({ databaseFor, onLeave }: { readonly databaseFor: (name: string) => string; readonly onLeave: () => void }) {
  const key = databaseFor(CAMPAIGN_RECORD_KEY);
  const [record, setRecord] = useState<CampaignRecord | null>(() => loadCampaign(localStorage, key));
  if (!record) {
    return (
      <main className="start">
        <h1>The campaign could not be opened</h1>
        <p role="alert">Its record on this device is damaged, so it is left as it is. Each settlement&apos;s saves are untouched.</p>
        <Button ref={(button) => { button?.focus(); }} onClick={onLeave}>Choose another game</Button>
      </main>
    );
  }
  const current = currentSettlement(record);
  return (
    <App
      key={current.number} database={databaseFor(current.database)} onLeave={onLeave} {...(current.founding ? { founding: current.founding } : {})}
      campaign={{
        record,
        read: (settlement) => readSettlement(databaseFor(settlement.database)),
        onFound: (world) => {
          const next = foundNext(record, world);
          saveCampaign(localStorage, key, next);
          setRecord(next);
        },
      }}
    />
  );
}

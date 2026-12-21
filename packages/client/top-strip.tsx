import { dayOfTick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { population, speeds, stockReport } from '@civilarium/runtime/messages';
import type { Speed } from '@civilarium/runtime/messages';
import type { MouseEvent } from 'react';
import { Button } from './button.tsx';
import { plural } from './words.ts';

interface Props {
  readonly world: World;
  /** Null while paused. */
  readonly speed: Speed | null;
  readonly lag: number;
  readonly warning: string | null;
  readonly savesOpen: boolean;
  readonly onSaves: (event: MouseEvent<HTMLElement>) => void;
  readonly foodOpen: boolean;
  readonly onFood: (event: MouseEvent<HTMLElement>) => void;
  readonly onSpeed: (speed: Speed | null) => void;
  /** The pinned citizen's name, if any, and the way back to them. */
  readonly pinned: string | null;
  readonly onFind: (event: MouseEvent<HTMLElement>) => void;
}

/** Two days of ticks: less than this comes and goes unnoticed. */
const VISIBLE_LAG = 8;
/** Fewer days than this in store is worth the player's attention. */
const LOW_DAYS = 5;

export function TopStrip({ world, speed, lag, warning, savesOpen, onSaves, foodOpen, onFood, onSpeed, pinned, onFind }: Props) {
  const food = stockReport(world, 'food').daysStored;
  const water = stockReport(world, 'water').daysStored;
  const low = (days: number): string => (days < LOW_DAYS ? 'reading low' : 'reading');
  return (
    <header className="strip">
      <div className="readings">
        <Button className="reading" aria-expanded={savesOpen} onClick={onSaves}><span>Day</span> <b>{dayOfTick(world.tick)}</b></Button>
        <p className="reading people"><span>People</span> <b>{population(world)}</b></p>
        <Button className={low(food)} aria-expanded={foodOpen} onClick={onFood}><span>Food</span> <b>{plural(food, 'day')}</b></Button>
        <p className={low(water)}><span>Water</span> <b>{plural(water, 'day')}</b></p>
      </div>
      <div className="speeds" role="group" aria-label="Speed">
        <Button aria-pressed={speed === null} aria-label="Pause" onClick={() => { onSpeed(null); }}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" /></svg>
        </Button>
        {speeds.map((s) => (
          <Button key={s} aria-pressed={speed === s} aria-label={`Play at ${s} times speed`} onClick={() => { onSpeed(s); }}>{s}×</Button>
        ))}
      </div>
      {pinned !== null && (
        <div className="pin" role="group" aria-label="Pinned">
          <span>Pinned: {pinned}</span> <Button onClick={onFind}>Find {pinned}</Button>
        </div>
      )}
      {lag > VISIBLE_LAG && <p className="notice">Catching up</p>}
      {warning !== null && <p className="notice" role="alert">{warning}</p>}
    </header>
  );
}

import { useState } from 'react';
import type { MouseEvent } from 'react';
import { Button } from './button.tsx';
import type { EmptiedReport } from './emptied.ts';
import { amount } from './words.ts';

// Civilarium 1.1 Task 3 (decision 3, GDD section 05): no one is left. The game is paused, the last year is shown,
// and the ways on are offered: an earlier save, the same island again, or in a campaign the next settlement.

export function EmptiedScreen({ report, onSaves, onRestart, onFound, onClose }: {
  readonly report: EmptiedReport;
  readonly onSaves: (event: MouseEvent<HTMLElement>) => void;
  /** Starts the same island again, which replaces its saves, so it asks first. */
  readonly onRestart: () => void;
  /** Only in a campaign. */
  readonly onFound?: () => void;
  /** Hides the screen, to look at the island as it was left. */
  readonly onClose: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <section className="emptied" role="dialog" aria-labelledby="emptied-title">
      <h2 id="emptied-title" tabIndex={-1} ref={(heading) => { heading?.focus(); }}>No one is left on the island</h2>
      <p>Day {report.day}. The island is paused. This is its last year, to show what went wrong.</p>
      <h3>Food and water in the hall</h3>
      <ul className="emptied-stocks">
        {report.stocks.map((s) => <li key={s.day}>Day {s.day}: {amount(s.food)} food, {amount(s.water)} water</li>)}
      </ul>
      <h3>Deaths and departures</h3>
      {report.losses.length > 0
        ? <ul className="emptied-losses">{report.losses.map((line, i) => <li key={i}>{line}</li>)}</ul>
        : <p>No one died or left in the last year.</p>}
      <div className="emptied-actions">
        {onFound && <Button onClick={onFound}>Found the next settlement</Button>}
        <Button onClick={onSaves}>Load a prior save</Button>
        {asking ? (
          <div className="confirm" role="group" aria-label="Start the same island again?">
            <p>Every branch, bookmark and save of this island will be deleted. They cannot be got back.</p>
            <Button className="danger" onClick={() => { setAsking(false); onRestart(); }}>Delete them and start again</Button>
            <Button ref={(button) => { button?.focus(); }} onClick={() => { setAsking(false); }}>Keep them</Button>
          </div>
        ) : <Button onClick={() => { setAsking(true); }}>Start the same island again…</Button>}
        <Button onClick={onClose}>Look at the island</Button>
      </div>
    </section>
  );
}

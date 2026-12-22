import { useId, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import type { WorldView } from '@civilarium/contracts';
import { LAB_GROUPS, laboratorySeries } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { download } from './download.ts';
import { labCsv, latestText, periodRows } from './lab-words.ts';
import { labOverlay } from './overlays.ts';
import type { Period } from './lab-words.ts';

// Phase 7 Task 8 (decision 7; GDD section 06 Laboratory: "Recorded population, economy, wealth, ecology, networks,
// stability and mobility … Compare periods and export selected series locally").

interface Props {
  readonly world: WorldView;
  /** Forecasts start from a save, so this opens the saves (decision 7: forecasts open from the same panel). */
  readonly onForecasts: (event: MouseEvent<HTMLElement>) => void;
}

const MONTH_TICKS = 30 * 4;

function PeriodPicker({ legend, months, value, onChange }: {
  readonly legend: string; readonly months: number; readonly value: Period; readonly onChange: (period: Period) => void;
}) {
  const clamp = (n: number) => Math.min(months, Math.max(1, Number.isFinite(n) ? Math.round(n) : 1));
  return (
    <fieldset className="period">
      <legend>{legend}</legend>
      <label>From month <input type="number" min={1} max={months} value={value.from}
        onChange={(e) => { const from = clamp(Number(e.target.value)); onChange({ from, to: Math.max(from, value.to) }); }} /></label>
      <label>to month <input type="number" min={1} max={months} value={value.to}
        onChange={(e) => { const to = clamp(Number(e.target.value)); onChange({ from: Math.min(value.from, to), to }); }} /></label>
    </fieldset>
  );
}

export function LaboratoryPanel({ world, onForecasts }: Props) {
  const id = useId();
  // Closed months never change, so the series are rebuilt only when another month closes.
  const closedMonths = Math.floor(world.tick / MONTH_TICKS);
  const lab = useMemo(() => laboratorySeries(world), [closedMonths]);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [a, setA] = useState<Period>({ from: 1, to: 1 });
  const [b, setB] = useState<Period | null>(null);
  const last = Math.max(1, lab.months);
  const second = b ?? { from: last, to: last };
  return (
    <>
      <h2>Laboratory</h2>
      <p>What the island has recorded, month by month, rebuilt from its own ledger and events. Nothing here changes the game.</p>
      <p className="legend">{labOverlay(world).legend}</p>
      {lab.months === 0 ? <p>The first month has not closed yet.</p> : <>
        {LAB_GROUPS.map((group) => (
          <section key={group} aria-labelledby={`${id}-${group}`}>
            <h3 id={`${id}-${group}`}>{group}</h3>
            <ul className="lab-series">
              {lab.series.filter((s) => s.group === group).map((s) => (
                <li key={s.key}>
                  <label>
                    <input
                      type="checkbox" checked={chosen.includes(s.key)}
                      onChange={() => { setChosen((now) => (now.includes(s.key) ? now.filter((k) => k !== s.key) : [...now, s.key])); }}
                    />{' '}{s.name}: {latestText(s)}
                  </label>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <h3>Export</h3>
        <p>Ticked series go into one CSV file, one row per month, in the units the game stores. It stays on this device.</p>
        <Button disabled={chosen.length === 0} onClick={() => { download(`civilarium-laboratory-${world.seed}-${lab.months}-months.csv`, labCsv(lab, chosen), 'text/csv'); }}>
          Export the ticked series
        </Button>
        <h3>Compare two periods</h3>
        <p>Each figure is the monthly average over the period.</p>
        <div className="periods">
          <PeriodPicker legend="First period" months={last} value={a} onChange={setA} />
          <PeriodPicker legend="Second period" months={last} value={second} onChange={setB} />
        </div>
        <div className="table-scroll" role="region" aria-label="The two periods side by side" tabIndex={0}>
          <table>
            <caption>Months {a.from}–{a.to} against months {second.from}–{second.to}</caption>
            <thead><tr><th scope="col">Series</th><th scope="col">First</th><th scope="col">Second</th><th scope="col">Change</th></tr></thead>
            <tbody>
              {periodRows(lab, a, second).map((row) => (
                <tr key={row.key}><th scope="row">{row.group}: {row.name}</th><td>{row.a}</td><td>{row.b}</td><td>{row.change}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
      <h3>Forecasts</h3>
      <p>A forecast starts from a save: open the saves and choose Forecast beside one.</p>
      <Button onClick={onForecasts}>Open the saves</Button>
    </>
  );
}

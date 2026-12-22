import { useId, useState } from 'react';
import type { ForecastRun, PlanName } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { forecastReport, HORIZONS, PATHS, PLAN_NAMES } from './forecast-words.ts';
import type { Row } from './forecast-words.ts';

// Phase 7 Task 7 (decisions 2, 3 and 5; GDD "Compare two futures" step 5): choose plans, paths and horizon for a
// forecast from one save, watch it run, cancel it, and read what usually happens from there.

export interface ForecastChoice {
  readonly plans: readonly PlanName[];
  readonly paths: number;
  readonly years: number;
}

interface Props {
  /** The save the forecast starts from, and its name in the list. */
  readonly from: string;
  readonly progress: { readonly done: number; readonly total: number; readonly canceled?: true } | null;
  readonly run: ForecastRun | null;
  readonly onStart: (choice: ForecastChoice) => void;
  readonly onCancel: () => void;
  /** Phase 7 Task 10: the result, its settings and its seed, to a local file. */
  readonly onExport: (run: ForecastRun) => void;
}

const ORDER = Object.keys(PLAN_NAMES) as PlanName[];

interface Choice<T> { readonly value: T; readonly label: string; readonly disabled?: boolean }

/** A radio group: arrow keys move the choice on every platform, and every option is in view, with its reason if it is off. */
function Choices<T extends string | number>({ legend, choices, value, onChange }: {
  readonly legend: string; readonly choices: readonly Choice<T>[]; readonly value: T; readonly onChange: (value: T) => void;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend>{legend}</legend>
      {choices.map((choice) => (
        <label key={String(choice.value)} className={choice.disabled ? 'off' : undefined}>
          <input
            type="radio" name={name} value={String(choice.value)} checked={choice.value === value} disabled={choice.disabled === true}
            onChange={() => { onChange(choice.value); }}
          />{' '}{choice.label}
        </label>
      ))}
    </fieldset>
  );
}

function Table({ caption, rows }: { readonly caption: string; readonly rows: readonly Row[] }) {
  return (
    <div className="table-scroll" role="region" aria-label={caption} tabIndex={0}>
      <table>
        <caption>{caption}</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">Low (p10)</th><th scope="col">Middle (p50)</th><th scope="col">High (p90)</th><th scope="col">Out of</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.measure}><th scope="row">{row.measure}</th>{row.cells.map((cell, i) => <td key={i}>{cell}</td>)}<td>{row.note}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ForecastView({ from, progress, run, onStart, onCancel, onExport }: Props) {
  const id = useId();
  const [plan, setPlan] = useState<PlanName>('hold-course');
  const [against, setAgainst] = useState<PlanName | 'none'>('none');
  const [paths, setPaths] = useState(100);
  const [years, setYears] = useState(10);
  const running = progress !== null && !progress.canceled && progress.done < progress.total && run === null;
  const report = run && forecastReport(run, from);
  return (
    <section className="forecast" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>Forecast from {from}</h2>
      <p>Many futures from this save, each with its own weather and events. Two plans are compared on the same ones.</p>
      <form className="forecast-form" onSubmit={(event) => { event.preventDefault(); }}>
        <Choices<PlanName>
          legend="Plan" value={plan} choices={ORDER.map((name) => ({ value: name, label: PLAN_NAMES[name] }))}
          onChange={(next) => { setPlan(next); if (next === against) setAgainst('none'); }}
        />
        <Choices<PlanName | 'none'>
          legend="Compare with" value={against} onChange={setAgainst}
          choices={[{ value: 'none', label: 'Nothing: this plan alone' }, ...ORDER.filter((name) => name !== plan).map((name) => ({ value: name, label: PLAN_NAMES[name] }))]}
        />
        <Choices<number>
          legend="Paths" value={paths} onChange={setPaths}
          choices={PATHS.map((p) => ({ value: p.paths, label: `${p.paths.toLocaleString('en')}${p.why ? `: ${p.why}` : ''}`, disabled: !p.ready }))}
        />
        <Choices<number>
          legend="Horizon" value={years} onChange={setYears}
          choices={HORIZONS.map((h) => ({ value: h.years, label: `${h.label}${h.why ? `: ${h.why}` : ''}`, disabled: !h.ready }))}
        />
        <Button disabled={running} onClick={() => { onStart({ plans: against === 'none' || against === plan ? [plan] : [plan, against], paths, years }); }}>
          Run the forecast
        </Button>
      </form>
      <div aria-live="polite">
        {running && <>
          <p>Forecasting: {progress.done} of {progress.total} paths.</p>
          <Button onClick={onCancel}>Cancel the forecast</Button>
        </>}
        {run && !report && <p>Forecast canceled before any path finished. Nothing was changed.</p>}
        {report && <>
          <h3>{report.title}</h3>
          {report.exploratory && <p className="exploratory">Exploratory: horizons beyond ten years have not been checked separately.</p>}
          {report.facts.map((fact) => <p key={fact}>{fact}</p>)}
          <Button onClick={() => { onExport(run); }}>Export the forecast</Button>
          <p>The file holds the results with the seed and settings that made them, so running it again gives the same.</p>
          {report.plans.map((p) => (
            <div key={p.name}>
              <h4>{p.name}</h4>
              <p>{p.headline}</p>
              <Table caption={`${p.name} at the horizon, across paths`} rows={p.rows} />
            </div>
          ))}
          {report.paired && <>
            <h4>The change, path by path</h4>
            <Table caption={report.paired.caption} rows={report.paired.rows} />
          </>}
        </>}
      </div>
    </section>
  );
}

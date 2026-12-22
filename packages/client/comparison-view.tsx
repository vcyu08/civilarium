import type { Comparison } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { changeText, chartPoints, deltaRows, MEASURES, valueText } from './comparison-words.ts';
import { branchName } from './save-tree.ts';

// Phase 6 Task 5 (decision 3): the aligned two-branch charts, the delta table and the changed settings.

interface Props {
  readonly comparison: Comparison | null;
  /** The job under way, if one is. */
  readonly progress: { readonly done: number; readonly total: number; readonly canceled?: true } | null;
  readonly onCancel: () => void;
}

const WIDTH = 240;
const HEIGHT = 60;

export function ComparisonView({ comparison, progress, onCancel }: Props) {
  if (!comparison) {
    if (!progress) return null;
    return (
      <section className="comparison" aria-live="polite">
        {progress.canceled ? <p>Comparison canceled. Nothing was changed.</p> : <>
          <p>Comparing: step {progress.done} of {progress.total}.</p>
          <Button onClick={onCancel}>Cancel the comparison</Button>
        </>}
      </section>
    );
  }
  const a = branchName(comparison.a.place.branchId);
  const b = branchName(comparison.b.place.branchId);
  const from = `Day ${comparison.fromDay}`;
  const at = `Day ${comparison.day}`;
  return (
    <section className="comparison" aria-live="polite">
      <h2>{a} against {b}, aligned at {at}</h2>
      <div className="table-scroll" role="region" aria-label="The change at the aligned day" tabIndex={0}>
      <table>
        <caption>At the close of {at}. The change is {b} less {a}.</caption>
        <thead><tr><th scope="col">Measure</th><th scope="col">{a}</th><th scope="col">{b}</th><th scope="col">Change</th></tr></thead>
        <tbody>
          {deltaRows(comparison).map((row) => (
            <tr key={row.measure}><th scope="row">{row.measure}</th><td>{row.a}</td><td>{row.b}</td><td>{row.change}</td></tr>
          ))}
        </tbody>
      </table>
      </div>
      <h3>Changed settings</h3>
      {comparison.changed.length === 0
        ? <p>None: both played the same commands after they parted.</p>
        : <ul>{comparison.changed.map((entry) => <li key={`${entry.branchId}:${entry.command.seq}`}>{changeText(entry, branchName)}</li>)}</ul>}
      <h3>Day by day, {from} to {at}</h3>
      <ul className="charts">
        {MEASURES.map(({ key, name }) => {
          const lines = chartPoints(comparison, key, WIDTH, HEIGHT);
          const span = (series: Comparison['a']['series']) => `${valueText(key, series[0]?.[key] ?? 0)} to ${valueText(key, series.at(-1)?.[key] ?? 0)}`;
          return (
            <li key={key}>
              <svg role="img" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-label={`${name}, ${from} to ${at}: ${a} ${span(comparison.a.series)}; ${b} ${span(comparison.b.series)}.`}>
                <polyline className="line-a" points={lines.a} />
                <polyline className="line-b" points={lines.b} />
              </svg>
              <p aria-hidden="true">{name}: <span className="key-a">{a}</span>, <span className="key-b">{b}</span></p>
            </li>
          );
        })}
      </ul>
      <p>Each line is rebuilt from its save&apos;s own records: nothing was played again, and neither save changed.</p>
    </section>
  );
}

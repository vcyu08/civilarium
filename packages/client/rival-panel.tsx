import type { WorldView } from '@civilarium/contracts';
import { rivalReport } from './rival-words.ts';

// Phase 8 Task 7 (decision 8; TDD M07 "Expose both histories in treaty details"): the village upriver, its trust and
// yours, the aquifer you share, and every water review, all as text and one table.

export function RivalPanel({ world }: { readonly world: WorldView }) {
  const report = rivalReport(world);
  if (!report) return <><h2>Village upriver</h2><p>This island has no village upriver.</p></>;
  return (
    <>
      <h2>Village upriver</h2>
      {report.summary.map((line) => <p key={line}>{line}</p>)}
      <h3>Trust</h3>
      <p>{report.trust}</p>
      <p>Each review moves each side's trust a fifth of the way toward whether the other conserved.</p>
      <h3>Water reviews</h3>
      <p>{report.returns}</p>
      <p>Choose for the next review in the water panel.</p>
      {report.rows.length > 0 && (
        <div className="table-scroll" role="region" aria-label="Every water review" tabIndex={0}>
          <table>
            <caption>Every water review</caption>
            <thead><tr><th scope="col">Year</th><th scope="col">You</th><th scope="col">They</th><th scope="col">Scores, yours first</th><th scope="col">Trust after, yours first</th></tr></thead>
            <tbody>
              {report.rows.map((row) => (
                <tr key={row.year}><th scope="row">{row.year}</th><td>{row.mine}</td><td>{row.theirs}</td><td>{row.scores}</td><td>{row.trust}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {report.searches.length > 0 && <>
        <h3>Their strategy</h3>
        {report.searches.map((line) => <p key={line}>{line}</p>)}
      </>}
    </>
  );
}

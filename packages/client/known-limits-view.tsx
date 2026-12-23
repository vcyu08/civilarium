import { KNOWN_LIMITS, KNOWN_LIMITS_INTRO } from './known-limits.ts';

/** Phase 9 Task 12 (decision 10): the known limits, closed until asked for, below the start screen's games. */
export function KnownLimits() {
  return (
    <details className="limits">
      <summary>Known limits</summary>
      <p><i>{KNOWN_LIMITS_INTRO}</i></p>
      {KNOWN_LIMITS.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.lines?.map((line) => <p key={line}>{line}</p>)}
          {section.items && (
            <ul>{section.items.map(({ lead, text }) => <li key={lead}><b>{lead}</b> {text}</li>)}</ul>
          )}
          {section.table && (
            <div className="table-scroll">
              <table>
                {section.table.caption && <caption>{section.table.caption}</caption>}
                <thead><tr>{section.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                <tbody>
                  {section.table.rows.map((row) => (
                    <tr key={row[0]}>{row.map((cell, i) => (i === 0 ? <th key={i} scope="row">{cell}</th> : <td key={i}>{cell}</td>))}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {section.after?.map((line) => <p key={line}>{line}</p>)}
        </section>
      ))}
    </details>
  );
}

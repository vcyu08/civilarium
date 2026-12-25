import { palette as c } from './palette.ts';

// 1.2 Task 6 (GDD section 06, shape language: hexagons for "the map legend"): what each ground color means, and the
// color it turns in the dry season. It opens from the map buttons.

export interface LegendEntry {
  readonly label: string;
  readonly color: string;
  /** The dry season's color, where it changes (land.ts). */
  readonly dry: string | null;
}

export const LEGEND: readonly LegendEntry[] = [
  { label: 'Grass', color: c.grass, dry: c.grassDry },
  { label: 'Fertile land', color: c.fertile, dry: c.grassDry },
  { label: 'Hills', color: c.hills, dry: c.hillsDry },
  { label: 'Forest', color: c.forest, dry: null },
  { label: 'Stone', color: c.rock, dry: null },
  { label: 'Water', color: c.river, dry: null },
];

function Hex({ color }: { readonly color: string }) {
  return (
    <svg className="legend-hex" viewBox="0 0 20 22" aria-hidden="true" focusable="false">
      <polygon points="10,1 19,6 19,16 10,21 1,16 1,6" fill={color} stroke={c.ink} strokeOpacity={0.35} strokeWidth={1} />
    </svg>
  );
}

export function MapLegend() {
  return (
    <section className="legend" aria-labelledby="legend-title">
      <h3 id="legend-title">Map legend</h3>
      <table>
        <thead><tr><th scope="col">Ground</th><th scope="col">Usual</th><th scope="col">Dry season</th></tr></thead>
        <tbody>
          {LEGEND.map((entry) => (
            <tr key={entry.label}>
              <th scope="row">{entry.label}</th>
              <td><Hex color={entry.color} /></td>
              <td>{entry.dry === null ? <span className="same">Same</span> : <Hex color={entry.dry} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

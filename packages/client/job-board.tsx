import type { Building, World } from '@civilarium/contracts';
import { jobsAt, fishOutlook, fishRequest } from '@civilarium/runtime/messages';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { boardEntries, placesCommand } from './jobs.ts';
import { jobsOverlay } from './overlays.ts';
import { outlookLines } from './fish.ts';

/** All the places a building has: the crew's at the hall, the teachers' at a school. */
const allPlaces = (building: Building): number => jobsAt(building.type);

/** Decision 9: one fewer or one more place offered. A citizen is never made to take one. */
export function PlacesControl({ world, building, onCommand }: {
  readonly world: World; readonly building: Building; readonly onCommand: (command: CommandContent) => void;
}) {
  const most = allPlaces(building);
  if (most === 0) return null;
  const offered = Math.min(most, building.places ?? most);
  return (
    <div className="actions places">
      <span>Places offered: {offered} of {most}</span>
      <Button disabled={offered === 0} onClick={() => { onCommand(placesCommand(world, building, offered - 1)); }}>Offer one fewer</Button>
      <Button disabled={offered === most} onClick={() => { onCommand(placesCommand(world, building, offered + 1)); }}>Offer one more</Button>
      {building.type === 'dock' && (
        <ul aria-label="Fish stock">
          {outlookLines(fishOutlook(world, fishRequest(world))).map((line) => <li key={line}>{line}</li>)}
          {offered > 0 && <li>{`With one place fewer: ${outlookLines(fishOutlook(world, fishRequest(world, { buildingId: building.id, places: offered - 1 })))[0] ?? ''}`}</li>}
        </ul>
      )}
    </div>
  );
}

/** GDD section 02: open jobs, what each needs and why nobody has taken it. The map outlines the same buildings. */
export function JobBoard({ world, onCommand }: { readonly world: World; readonly onCommand: (command: CommandContent) => void }) {
  const entries = boardEntries(world);
  return (
    <>
      <h2>Job board</h2>
      <p className="legend">{jobsOverlay(world).legend}</p>
      {entries.length === 0 && <p>Every place offered is taken.</p>}
      {entries.map(({ vacancy, title, lines }) => (
        <section key={vacancy.building.id} className="vacancy" aria-label={title}>
          <h3>{title}</h3>
          <ul>{lines.map((line) => <li key={line}>{line}</li>)}</ul>
          <PlacesControl world={world} building={vacancy.building} onCommand={onCommand} />
        </section>
      ))}
    </>
  );
}

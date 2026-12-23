import type { WaterChoice, World } from '@civilarium/contracts';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { stockReport } from '@civilarium/runtime/messages';
import { placeOf } from './cells.ts';
import { outlookText } from './food-panel.tsx';
import { waterOverlay } from './overlays.ts';
import { amount, buildingNames } from './words.ts';

// Phase 7 Task 9 (decision 8; GDD section 06: "the water panel shows coverage"). The Water reading opens it; every
// number is a sum of ledger entries, and its list of homes is the map's overlay in words.

const CHOICES: readonly { readonly choice: WaterChoice; readonly label: string; readonly effect: string }[] = [
  { choice: 'conserve', label: 'Conserve', effect: 'draw only the village\'s need' },
  { choice: 'extract', label: 'Extract', effect: 'draw half as much again, for irrigation' },
];

const verb = (choice: WaterChoice): string => (choice === 'conserve' ? 'conserve' : 'extract');

/**
 * Phase 8 Task 3 (decisions 3 and 4): in a rival game, the year's water review. The clock holds before each year
 * closes and opens this, so the choice is made before the review settles it. The full treaty details came with Phase 8 Task 7.
 */
function WaterReview({ world, onCommand }: { readonly world: World; readonly onCommand: (command: CommandContent) => void }) {
  const rival = world.rival;
  if (!rival) return null;
  const last = rival.reviews.at(-1);
  return (
    <section className="water-review" aria-label="Water review">
      <h3>Water review</h3>
      <p>At each year's close, you and the village upriver each choose to conserve or to extract from the aquifer you share.</p>
      <p>This year you {verb(rival.inForce.mine)} and they {verb(rival.inForce.theirs)}. At the next review you will {verb(rival.choice)}.</p>
      <div role="group" aria-label="Your choice for the next review">
        {CHOICES.map(({ choice, label, effect }) => (
          <Button key={choice} aria-pressed={rival.choice === choice} onClick={() => { onCommand({ type: 'SetWaterChoice', choice }); }}>
            {label}: {effect}
          </Button>
        ))}
      </div>
      {last && <p>Year {last.year}: you chose to {verb(last.mine)} and they chose to {verb(last.theirs)}. Scores {last.scores[0]} to {last.scores[1]}.</p>}
    </section>
  );
}

export function WaterPanel({ world, onCommand }: { readonly world: World; readonly onCommand: (command: CommandContent) => void }) {
  const report = stockReport(world, 'water');
  const overlay = waterOverlay(world);
  const { lastDay, stored, capacity, totalUnmet } = report;
  const short = overlay.cells.filter((c) => c.level < 1000);
  const homes = new Map(world.buildings.map((b) => [b.tileId, b]));
  return (
    <>
      <h2>Water</h2>
      <WaterReview world={world} onCommand={onCommand} />
      <p>{outlookText(report)}</p>
      <p className="legend">{overlay.legend}</p>
      <dl>
        <div><dt>In store</dt> <dd>{amount(stored)} of {amount(capacity)}</dd></div>
      </dl>
      {lastDay ? (
        <>
          <h3>Day {lastDay.day}</h3>
          <dl>
            {lastDay.made.map((m) => <div key={m.building}><dt>{buildingNames[m.type]}</dt> <dd>+{amount(m.quantity)}</dd></div>)}
            {lastDay.made.length === 0 && <div><dt>Drawn</dt> <dd>0</dd></div>}
            <div><dt>Drunk</dt> <dd>−{amount(lastDay.used)}</dd></div>
            {lastDay.unmet > 0 && <div><dt>Unmet</dt> <dd>{amount(lastDay.unmet)}</dd></div>}
          </dl>
        </>
      ) : <p>Water drawn and drunk is counted when a day ends. Start the clock to see the first.</p>}
      <h3>Homes</h3>
      <p>{overlay.cells.length === 0 ? 'Nobody has a home yet.'
        : short.length === 0 ? `All ${overlay.cells.length} homes have their water.`
          : `${short.length} of ${overlay.cells.length} homes have someone owed water.`}</p>
      {short.length > 0 && (
        <ul>{short.map((c) => <li key={c.tileId}>{buildingNames[homes.get(c.tileId)?.type ?? 'house']}, {placeOf(world, c.tileId)}: {Math.round(c.level / 10)}% have their water</li>)}</ul>
      )}
      {totalUnmet > 0 && <p>{amount(totalUnmet)} water missed in all.</p>}
    </>
  );
}

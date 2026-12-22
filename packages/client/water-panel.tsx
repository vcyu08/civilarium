import type { World } from '@civilarium/contracts';
import { stockReport } from '@civilarium/runtime/messages';
import { placeOf } from './cells.ts';
import { outlookText } from './food-panel.tsx';
import { waterOverlay } from './overlays.ts';
import { amount, buildingNames } from './words.ts';

// Phase 7 Task 9 (decision 8; GDD section 06: "the water panel shows coverage"). The Water reading opens it; every
// number is a sum of ledger entries, and its list of homes is the map's overlay in words.

export function WaterPanel({ world }: { readonly world: World }) {
  const report = stockReport(world, 'water');
  const overlay = waterOverlay(world);
  const { lastDay, stored, capacity, totalUnmet } = report;
  const short = overlay.cells.filter((c) => c.level < 1000);
  const homes = new Map(world.buildings.map((b) => [b.tileId, b]));
  return (
    <>
      <h2>Water</h2>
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

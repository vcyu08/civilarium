import type { World } from '@civilarium/contracts';
import { budgetView, stockReport } from '@civilarium/runtime/messages';
import { priceText } from './budget-panel.tsx';
import type { StockReport } from '@civilarium/runtime/messages';
import { foodOverlay } from './overlays.ts';
import { amount, buildingNames, plural } from './words.ts';

export function outlookText({ outlook, daysStored }: StockReport): string {
  switch (outlook.kind) {
    case 'unknown': return `With no harvest, the stores would last ${plural(daysStored, 'day')}.`;
    case 'growing': return `The stores are growing. With no harvest, they would last ${plural(daysStored, 'day')}.`;
    case 'empty': return 'The stores are empty.';
    case 'emptying': return `The stores run out in ${plural(outlook.days, 'day')} at this rate, or ${plural(daysStored, 'day')} with no harvest.`;
  }
}

/** Where food came from and went on the last full day. Every number is a sum of ledger entries. */
export function FoodPanel({ world }: { readonly world: World }) {
  const report = stockReport(world, 'food');
  const budget = budgetView(world);
  const { lastDay, stored, capacity, waiting, totalUnmet } = report;
  return (
    <>
      <h2>Food</h2>
      <p>{outlookText(report)}</p>
      <p className="legend">{foodOverlay(world).legend}</p>
      <dl>
        <div><dt>In store</dt> <dd>{amount(stored)} of {amount(capacity)}</dd></div>
        {budget.currency && <div><dt>Price</dt> <dd>{priceText(budget.foodPrice)}</dd></div>}
        {budget.currency && <div><dt>Held in reserve</dt> <dd>{amount(Math.min(stored, budget.reserve))}</dd></div>}
        {budget.shortOfMoney > 0 && <div><dt>Households that cannot afford a day's food</dt> <dd>{budget.shortOfMoney}</dd></div>}
        {waiting > 0 && <div><dt>Waiting for a path to the hall</dt> <dd>{amount(waiting)}</dd></div>}
      </dl>
      {lastDay ? (
        <>
          <h3>Day {lastDay.day}</h3>
          <dl>
            {lastDay.made.map((m) => (
              <div key={m.building}><dt>{buildingNames[m.type]}{m.dry && ', cut by the dry season'}</dt> <dd>+{amount(m.quantity)}</dd></div>
            ))}
            {lastDay.made.length === 0 && <div><dt>Harvest</dt> <dd>0</dd></div>}
            <div><dt>Eaten</dt> <dd>−{amount(lastDay.used)}</dd></div>
            {lastDay.wasted > 0 && <div><dt>Spoiled, stores full</dt> <dd>−{amount(lastDay.wasted)}</dd></div>}
            {lastDay.unmet > 0 && <div><dt>Unmet</dt> <dd>{amount(lastDay.unmet)}</dd></div>}
          </dl>
        </>
      ) : <p>Meals and harvests are counted when a day ends. Start the clock to see the first.</p>}
      {totalUnmet > 0 && <p>{amount(totalUnmet)} meals missed in all.</p>}
    </>
  );
}

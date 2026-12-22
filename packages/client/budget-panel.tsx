import type { WorldView } from '@civilarium/contracts';
import { budgetView, distributionView, householdBudgets, trustWarning, happinessView, stockHistory, stockLevel } from '@civilarium/runtime/messages';
import type { CommandContent } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { ProposalAnswer } from './zoning.tsx';
import { proposalLine } from './zoning-words.ts';
import { proposalText } from './proposals.ts';
import { happinessLine, householdLines, stockLine, trustLine, wealthLines } from './wealth.ts';
import { amount, coinAmount, plural } from './words.ts';

// Phase 3 Task 10: the budget panel (GDD sections 05 and 06): wages, treasury and prices, and the reserve and ration
// controls, which take effect at the next dawn.

/** A price kept in ten-thousandths of a coin a unit. */
export const priceText = (price: number): string => `${coinAmount(Math.round(price / 100))} a unit`;

/** The budget effect of a grant, shown before it is chosen (GDD section 04). Grants are whole coins; funds hundredths. */
export function grantEffect(students: number, grant: number, treasury: number): string {
  if (grant === 0) return `No grants. ${plural(students, 'student')} on a course now; 5 coins each would cost ${coinAmount(students * 500)} a month.`;
  const cost = students * grant * 100;
  const months = cost === 0 ? null : Math.floor(treasury / cost);
  return `${grant} coins to each of ${plural(students, 'student')}: ${coinAmount(cost)} a month from the treasury${months === null ? '' : `, enough for ${plural(months, 'month')} at today's balance`}.`;
}

/** What a tax would have taken from yesterday's wages, shown before it is chosen. The 20% band needs Ledgers. */
export function taxEffect(wages: number, percent: number): string {
  if (percent === 0) return `No tax. At 10%, yesterday's ${coinAmount(wages)} coins of wages would have given the treasury about ${coinAmount(Math.floor(wages / 10))}.`;
  return `${percent}% of each wage goes to the treasury: about ${coinAmount(Math.floor((wages * percent) / 100))} of yesterday's ${coinAmount(wages)} coins. The 20% band needs Ledgers.`;
}

/** Phase 5 Task 3: the forest floor as a sentence, from the forest's habitat capacity of 500. */
export const floorText = (floor: number, forest: number): string =>
  `The share of the forest kept from felling: camps stop at ${amount((500_000 * floor) / 100)} of 500. The forest now stands at ${amount(forest)}.`;

export function BudgetPanel({ world, onCommand }: { readonly world: WorldView; readonly onCommand: (command: CommandContent) => void }) {
  const b = budgetView(world);
  const reserve = b.pending.foodReserveDays ?? b.policy.foodReserveDays;
  const ration = b.pending.rationPercent ?? b.policy.rationPercent;
  const immigration = b.pending.immigration ?? b.policy.immigration;
  const grant = b.pending.tuitionGrant ?? b.policy.tuitionGrant;
  const fee = b.pending.marketFeePercent ?? b.policy.marketFeePercent;
  const tax = b.pending.incomeTaxPercent ?? b.policy.incomeTaxPercent;
  const floor = b.pending.forestFloorPercent ?? b.policy.forestFloorPercent;
  const permits = b.pending.extractionPermits ?? b.policy.extractionPermits;
  const forestry = world.discoveries.some((d) => d.project === 'forestry');
  const later = (now: number, wanted: number) => (now === wanted ? '' : ' (from tomorrow)');
  const nameOf = (id: number) => world.citizens.find((c) => c.id === id)?.name ?? '';
  return (
    <>
      <h2>Budget</h2>
      {(world.proposals.length > 0 || (world.development?.proposals.length ?? 0) > 0) && (
        <section aria-label="Waiting for your answer">
          <h3>Waiting for your answer</h3>
          {world.development?.proposals.map((p) => (
            <ProposalAnswer key={p.id} id={p.id} line={`Cell ${p.tileId}: ${proposalLine(world, p.id)}`} onCommand={onCommand} />
          ))}
          {world.proposals.map((p) => (
            <div key={p.id} role="group" aria-label={proposalText(p, nameOf)}>
              <p>{proposalText(p, nameOf)} It lapses at the month close.</p>
              <Button onClick={() => { onCommand({ type: 'AnswerEvent', proposalId: p.id, accept: true }); }}>Accept</Button>
              <Button onClick={() => { onCommand({ type: 'AnswerEvent', proposalId: p.id, accept: false }); }}>Decline</Button>
            </div>
          ))}
        </section>
      )}
      {b.currency ? (
        <dl>
          <div><dt>Treasury</dt> <dd>{coinAmount(b.treasury)} coins</dd></div>
          <div><dt>Uncommitted</dt> <dd>{coinAmount(b.uncommitted)} coins, after {coinAmount(b.committed)} promised to grants</dd></div>
          <div><dt>Food price</dt> <dd>{priceText(b.foodPrice)}</dd></div>
          <div><dt>Wages yesterday</dt> <dd>{coinAmount(b.payroll.receipts)} coins to {plural(b.workersPaid, 'worker')}, all of the day's food sales</dd></div>
          <div><dt>Middle wage</dt> <dd>{coinAmount(b.payroll.median)} coins a day</dd></div>
          <div><dt>Households that cannot afford a day's food</dt> <dd>{b.shortOfMoney}</dd></div>
        </dl>
      ) : (
        <p>Food is shared out from the hall for free. Prices, wages and the treasury arrive with Currency. The public purse holds {coinAmount(b.treasury)} coins.</p>
      )}
      <section aria-label="Food reserve">
        <h3>Food reserve{later(b.policy.foodReserveDays, reserve)}</h3>
        <p>Food held back from sale: {amount(b.reserve)} now. Emergency meals still come from it.</p>
        <div role="group" aria-label="Days of food in reserve">
          {[0, 15, 30].map((days) => (
            <Button key={days} aria-pressed={reserve === days} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'foodReserve', value: days }); }}>{days} days</Button>
          ))}
        </div>
      </section>
      <section aria-label="Wealth">
        <h3>Wealth</h3>
        <dl>
          {[...wealthLines(distributionView(world)), trustLine(world.trust, world.lowTrustMonths, trustWarning(world)), happinessLine(happinessView(world))]
            .map(([term, value]) => <div key={term}><dt>{term}</dt> <dd>{value}</dd></div>)}
        </dl>
      </section>
      {b.currency && (
        <section aria-label="Household budgets">
          <h3>Household budgets</h3>
          <dl>
            {householdLines(householdBudgets(world), (id) => world.citizens.find((c) => c.id === id)?.name ?? '').map(([term, value]) => (
              <div key={term}><dt>{term}</dt> <dd>{value}</dd></div>
            ))}
          </dl>
        </section>
      )}
      <section aria-label="Ration">
        <h3>Ration{later(b.policy.rationPercent, ration)}</h3>
        <p>A smaller ration stretches the stores but leaves need unmet.</p>
        <div role="group" aria-label="Share of need eaten">
          {[80, 100].map((percent) => (
            <Button key={percent} aria-pressed={ration === percent} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'ration', value: percent }); }}>{percent}%</Button>
          ))}
        </div>
      </section>
      <section aria-label="Ecology">
        <h3>Fish and forest</h3>
        <dl>
          {[stockLine('Fish', 1_000_000, stockHistory(world, 'fish', 30), stockLevel(world, 'fish')),
            stockLine('Forest', 500_000, stockHistory(world, 'forest', 30), stockLevel(world, 'forest'))].map(([term, value]) => (
            <div key={term}><dt>{term}</dt> <dd>{value}</dd></div>
          ))}
        </dl>
      </section>
      <section aria-label="Forest floor">
        <h3>Forest floor{later(b.policy.forestFloorPercent, floor)}</h3>
        <p>{floorText(floor, stockLevel(world, 'forest'))}</p>
        <div role="group" aria-label="Share of forest kept">
          {[0, 20, 40].map((value) => (
            <Button key={value} aria-pressed={floor === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'forestFloor', value }); }}>{value}%</Button>
          ))}
        </div>
      </section>
      {forestry && (
        <section aria-label="Extraction permits">
          <h3>Extraction permits{later(b.policy.extractionPermits, permits)}</h3>
          <p>How many lumber camps may work. Camps beyond this stand idle, the newest first.</p>
          <div role="group" aria-label="Lumber camps allowed">
            {[1, 2].map((value) => (
              <Button key={value} aria-pressed={permits === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'extractionPermits', value }); }}>{plural(value, 'camp')}</Button>
            ))}
          </div>
        </section>
      )}
      <section aria-label="Immigration">
        <h3>Immigration{later(b.policy.immigration, immigration)}</h3>
        <p>{immigration === 1 ? 'Open: a household arrives at a month close when beds, food and water allow.' : 'Closed: nobody new arrives.'}</p>
        <div role="group" aria-label="Immigration">
          {([[1, 'Open'], [0, 'Closed']] as const).map(([value, label]) => (
            <Button key={value} aria-pressed={immigration === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'immigration', value }); }}>{label}</Button>
          ))}
        </div>
      </section>
      {b.currency && (
        <section aria-label="Tuition grants">
          <h3>Tuition grants{later(b.policy.tuitionGrant, grant)}</h3>
          <p>{grantEffect(b.students, grant, b.treasury)}</p>
          <div role="group" aria-label="Coins per student a month">
            {[0, 5].map((value) => (
              <Button key={value} aria-pressed={grant === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'tuitionGrant', value }); }}>{value} coins</Button>
            ))}
          </div>
        </section>
      )}
      {b.currency && (
        <section aria-label="Income tax">
          <h3>Income tax{later(b.policy.incomeTaxPercent, tax)}</h3>
          <p>{taxEffect(b.payroll.receipts, tax)}</p>
          <div role="group" aria-label="Tax on wages">
            {[0, 10, 20].map((value) => (
              <Button key={value} aria-pressed={tax === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'incomeTax', value }); }}>{value}%</Button>
            ))}
          </div>
        </section>
      )}
      {b.currency && (
        <section aria-label="Market fee">
          <h3>Market fee{later(b.policy.marketFeePercent, fee)}</h3>
          <p>Private sales pay {fee}% of the price to the treasury. Fees in the last 30 days: {coinAmount(b.feesMonth)} coins.</p>
          <div role="group" aria-label="Fee on private sales">
            {[0, 5].map((value) => (
              <Button key={value} aria-pressed={fee === value} onClick={() => { onCommand({ type: 'SetPolicy', policy: 'marketFee', value }); }}>{value}%</Button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

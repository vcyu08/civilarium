import { VICTORIES } from '@civilarium/contracts';
import type { ResearchId, WorldView } from '@civilarium/contracts';
import { conditionsOf, eraOpen, knowledgePerDay, researchView } from '@civilarium/runtime/messages';
import type { CommandContent, ProjectView } from '@civilarium/runtime/messages';
import { Button } from './button.tsx';
import { conditionText, resetText, streakText } from './victories.ts';
import { amount, plural } from './words.ts';

// Phase 3 Task 10: the research panel (GDD section 04). It explains what each project costs and gives, and its
// buttons choose one; points stay with a project when the player changes their mind (decision 11).

export const projectNames: Readonly<Record<ResearchId, string>> = {
  tools: 'Tools', pottery: 'Pottery', nets: 'Nets', cisterns: 'Cisterns', writing: 'Writing',
  roads: 'Roads', irrigation: 'Irrigation', currency: 'Currency', forestry: 'Forestry', sanitation: 'Sanitation',
  ledgers: 'Ledgers', academy: 'Academy', cropRotation: 'Crop rotation', guilds: 'Guilds', archives: 'Archives',
};

/** What each discovery gives (GDD section 04), and whether it does anything yet (Phase 3 decision 9). */
export const projectGives: Readonly<Record<ResearchId, string>> = {
  tools: 'The workshop, and quarries work 10% faster.', pottery: 'The granary.', nets: 'Docks land 20% more fish.',
  cisterns: 'The hall stores 240 more water.', writing: 'The school.', roads: 'Every path is paved, halving the walk.',
  irrigation: 'Farms yield 25% more for 4 water a day.', currency: 'The market, wages and household budgets.',
  forestry: 'Faster regrowth, in a later update.', sanitation: 'The clinic.',
  ledgers: 'District budgets and a tax band, in a later update.', academy: 'Schools make 50% more knowledge.',
  cropRotation: 'The dry season cuts farms by 20% instead of 40%.', guilds: 'Workshops reach farms two cells away, for double the inputs.',
  archives: 'Keeps discoveries after a collapse, in a later campaign.',
};

const eraNames = { dawn: 'Dawn', settlement: 'Settlement', antiquity: 'Antiquity' } as const;

/** The cost line: what it takes from here, first projects included, and how long at today's rate. */
export function costText(view: ProjectView, rate: number): string {
  if (view.status === 'discovered') return 'Discovered.';
  const first = view.first.length > 0 ? `Needs ${view.first.map((p) => projectNames[p]).join(' and ')} first. ` : '';
  const total = `${amount(view.remaining)} knowledge in all${view.points > 0 ? `, ${amount(view.points)} already put in` : ''}`;
  const time = view.days === null ? 'nothing is coming in' : `about ${plural(view.days, 'day')} at ${amount(rate)} a day`;
  return `${first}${view.status === 'era-locked' ? `Opens after three ${view.era === 'settlement' ? 'Dawn' : 'Settlement'} discoveries. ` : ''}${total}, ${time}.`;
}

/** 1.2 Task 1: the open project that needs the least knowledge from here; ties go to the first in content order. */
export function cheapestOpen(views: readonly ProjectView[]): ResearchId | null {
  let best: ProjectView | null = null;
  for (const v of views) if (v.status === 'open' && (best === null || v.remaining < best.remaining)) best = v;
  return best?.project ?? null;
}

export function ResearchPanel({ world, onCommand }: { readonly world: WorldView; readonly onCommand: (command: CommandContent) => void }) {
  const rate = knowledgePerDay(world);
  const views = researchView(world);
  const current = views.find((v) => v.chosen);
  const cheapest = cheapestOpen(views);
  const conditions = conditionsOf(world);
  const antiquity = eraOpen(world, 'antiquity');
  return (
    <>
      <h2>Research</h2>
      <p>
        {current ? `Studying ${projectNames[current.project]}: ${amount(current.points)} of ${amount(current.cost)}.` : 'Nothing is being studied; knowledge waits in store.'}
        {' '}The village makes {amount(rate)} knowledge a day.
      </p>
      {current && <Button onClick={() => { onCommand({ type: 'SetResearch', project: null }); }}>Stop studying {projectNames[current.project]}</Button>}
      {(['dawn', 'settlement', 'antiquity'] as const).map((era) => (
        <section key={era} aria-label={eraNames[era]}>
          <h3>{eraNames[era]}</h3>
          <ul className="projects">
            {views.filter((v) => v.era === era).map((v) => (
              <li key={v.project} className={v.project === cheapest ? 'cheapest' : undefined}>
                <p><b>{projectNames[v.project]}</b>, {amount(v.cost)} knowledge. {projectGives[v.project]}</p>
                {v.project === cheapest && <p className="tag">Cheapest available</p>}
                <p>{costText(v, rate)}</p>
                {v.status === 'open' && !v.chosen && (
                  <> <Button className="quiet" aria-label={`Study ${projectNames[v.project]}`} onClick={() => { onCommand({ type: 'SetResearch', project: v.project }); }}>Study</Button></>
                )}
                {v.chosen && <> <span>Being studied.</span></>}
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-label="Victories">
        <h3>Victories</h3>
        <p>In Antiquity, hold any one of these for 360 days in a row.</p>
        {VICTORIES.map((victory) => (
          <div key={victory}>
            <p><b>{streakText(victory, world.victory, antiquity)}</b></p>
            <ul>{conditions[victory].map((c) => <li key={c.name}>{conditionText(c)}</li>)}</ul>
            {world.victory.resets[victory] && <p>{resetText(world.victory.resets[victory])}</p>}
          </div>
        ))}
      </section>
    </>
  );
}

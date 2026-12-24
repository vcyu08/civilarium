import { dayOfTick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { budgetView, dryOutlook, eraOpen, population, researchView, speeds, stockReport, vacancies } from '@civilarium/runtime/messages';
import type { Speed } from '@civilarium/runtime/messages';
import { useState } from 'react';
import type { MouseEvent } from 'react';
import { Button } from './button.tsx';
import { projectNames } from './research-panel.tsx';
import { goalText } from './victories.ts';
import { amount, coinAmount, plural } from './words.ts';

interface Props {
  readonly world: World;
  /** Null while paused. */
  readonly speed: Speed | null;
  readonly lag: number;
  readonly warning: string | null;
  /** Phase 6 Task 9 (TDD section 10): with saving stopped, the last good save can be exported. */
  readonly onExport?: () => void;
  readonly savesOpen: boolean;
  readonly onSaves: (event: MouseEvent<HTMLElement>) => void;
  readonly foodOpen: boolean;
  readonly onFood: (event: MouseEvent<HTMLElement>) => void;
  readonly onSpeed: (speed: Speed | null) => void;
  /** The pinned citizen's name, if any, and the way back to them. */
  readonly pinned: string | null;
  readonly onFind: (event: MouseEvent<HTMLElement>) => void;
  readonly jobsOpen: boolean;
  readonly onJobs: (event: MouseEvent<HTMLElement>) => void;
  readonly researchOpen: boolean;
  readonly onResearch: (event: MouseEvent<HTMLElement>) => void;
  readonly budgetOpen: boolean;
  readonly onBudget: (event: MouseEvent<HTMLElement>) => void;
  readonly chronicleOpen: boolean;
  readonly onChronicle: (event: MouseEvent<HTMLElement>) => void;
  /** Phase 7 Task 9: the Water reading opens the water panel and its overlay. */
  readonly waterOpen: boolean;
  readonly onWater: (event: MouseEvent<HTMLElement>) => void;
  /** Phase 8 Task 7: only a rival game has a village upriver to open. */
  readonly hasRival: boolean;
  readonly rivalOpen: boolean;
  readonly onRival: (event: MouseEvent<HTMLElement>) => void;
  /** Phase 9 Task 2: only a campaign has settlements to list. */
  readonly hasCampaign?: boolean;
  readonly campaignOpen?: boolean;
  readonly onCampaign?: (event: MouseEvent<HTMLElement>) => void;
  /** Phase 9 Task 4: the settings, with the sound. */
  readonly settingsOpen: boolean;
  readonly onSettings: (event: MouseEvent<HTMLElement>) => void;
  /** Phase 7 Task 8. */
  readonly laboratoryOpen: boolean;
  readonly onLaboratory: (event: MouseEvent<HTMLElement>) => void;
}

/** GDD section 05: on Aurel the dry season is announced 30 days ahead, with the gap it would leave. */
export function dryWarning(world: World): string | null {
  const outlook = dryOutlook(world);
  if (!outlook) return null;
  const gap = outlook.gap > 0 ? ` At today's harvest the village would be about ${amount(outlook.gap)} food short over the season; ${amount(outlook.stored)} is in store.` : '';
  return `The dry season starts in ${plural(outlook.daysUntil, 'day')}. For 90 days farms yield 40% less.${gap}`;
}

/** Two days of ticks: less than this comes and goes unnoticed. */
const VISIBLE_LAG = 8;
/** Fewer days than this in store is worth the player's attention. */
const LOW_DAYS = 5;

export function TopStrip({
  world, speed, lag, warning, onExport, savesOpen, onSaves, foodOpen, onFood, onSpeed, pinned, onFind, jobsOpen, onJobs, researchOpen, onResearch, budgetOpen, onBudget,
  chronicleOpen, onChronicle, laboratoryOpen, onLaboratory, waterOpen, onWater, hasRival, rivalOpen, onRival,
  hasCampaign = false, campaignOpen = false, onCampaign, settingsOpen, onSettings,
}: Props) {
  // Island proposals and, in a rival game, proposed houses (Phase 8 Task 8) both wait in the budget panel.
  const waiting = world.proposals.length + (world.development?.proposals.length ?? 0);
  const studying = researchView(world).find((v) => v.chosen);
  const purse = budgetView(world).treasury;
  const open = vacancies(world).reduce((total, v) => total + v.open, 0);
  const dry = dryWarning(world);
  const food = stockReport(world, 'food').daysStored;
  const water = stockReport(world, 'water').daysStored;
  const low = (days: number): string => (days < LOW_DAYS ? 'reading low' : 'reading');
  // Phase 9 Task 6 (GDD section 06): a narrow screen shows day, food and water; More shows the rest (WCAG 1.4.10).
  const [more, setMore] = useState(false);
  return (
    <header className={more ? 'strip more' : 'strip'}>
      <div className="readings">
        <Button className="reading" aria-expanded={savesOpen} onClick={onSaves}><span>Day</span> <b>{dayOfTick(world.tick)}</b></Button>
        <p className="reading people"><span>People</span> <b>{population(world)}</b></p>
        <Button className={low(food)} aria-expanded={foodOpen} onClick={onFood}><span>Food</span> <b>{plural(food, 'day')}</b></Button>
        <Button className={low(water)} aria-expanded={waterOpen} onClick={onWater}><span>Water</span> <b>{plural(water, 'day')}</b></Button>
        {/* Civilarium 1.1 Task 4 (decision 4): what winning means, and how near it is; it opens the victories in Research. */}
        <Button className="reading extra goals" aria-expanded={researchOpen} onClick={onResearch}>
          <span>Goals</span> <b>{goalText(world.victory, eraOpen(world, 'antiquity'))}</b>
        </Button>
        <Button className="reading toggle" aria-expanded={more} onClick={() => { setMore(!more); }}><span>More</span> <b>readings</b></Button>
        <Button className="reading extra" aria-expanded={jobsOpen} onClick={onJobs}><span>Jobs</span> <b>{open} open</b></Button>
        <Button className="reading extra" aria-expanded={researchOpen} onClick={onResearch}>
          <span>Research</span> <b>{studying ? `${projectNames[studying.project]} ${Math.floor((100 * studying.points) / studying.cost)}%` : 'none'}</b>
        </Button>
        <Button className="reading extra" aria-expanded={budgetOpen} onClick={onBudget}><span>Treasury</span> <b>{coinAmount(purse)}{waiting > 0 ? `, ${waiting} waiting` : ''}</b></Button>
        <Button className="reading extra" aria-expanded={chronicleOpen} onClick={onChronicle}>
          <span>Chronicle</span> <b>read</b>
        </Button>
        {hasRival && (
          <Button className="reading extra" aria-expanded={rivalOpen} onClick={onRival}>
            <span>Upriver</span> <b>village</b>
          </Button>
        )}
        {hasCampaign && (
          <Button className="reading extra" aria-expanded={campaignOpen} onClick={onCampaign}>
            <span>Campaign</span> <b>settlements</b>
          </Button>
        )}
        <Button className="reading extra" aria-expanded={laboratoryOpen} onClick={onLaboratory}>
          <span>Laboratory</span> <b>records</b>
        </Button>
        <Button className="reading extra" aria-expanded={settingsOpen} onClick={onSettings}>
          <span>Settings</span> <b>sound</b>
        </Button>
      </div>
      <div className="speeds" role="group" aria-label="Speed">
        <Button aria-pressed={speed === null} aria-label="Pause" onClick={() => { onSpeed(null); }}>
          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1h3v10H2zM7 1h3v10H7z" /></svg>
        </Button>
        {speeds.map((s) => (
          <Button key={s} aria-pressed={speed === s} aria-label={`Play at ${s} times speed`} onClick={() => { onSpeed(s); }}>{s}×</Button>
        ))}
      </div>
      {pinned !== null && (
        <div className="pin" role="group" aria-label="Pinned">
          <span>Pinned: {pinned}</span> <Button onClick={onFind}>Find {pinned}</Button>
        </div>
      )}
      {lag > VISIBLE_LAG && <p className="notice">Catching up</p>}
      {warning !== null && (
        <p className="notice" role="alert">
          {warning}
          {onExport && <> <Button onClick={onExport}>Export the last good save</Button></>}
        </p>
      )}
      {dry !== null && <p className="notice dry">{dry}</p>}
    </header>
  );
}

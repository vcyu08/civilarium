import type { Branch, CitizenId, Founding, Tick, TileId, World } from '@civilarium/contracts';
import { AUTOSAVE_STOPPED, canonicalText, dryOutlook, forecastFile, NO_SAVED_GAME, openLab, openSimulation, population, vacancies } from '@civilarium/runtime/messages';
import type { Comparison, ForecastRun, LabLink, SaveEntry } from '@civilarium/runtime/messages';
import type { CommandContent, Opening, SettlementRead, SimLink, Speed } from '@civilarium/runtime/messages';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BuildTray } from './build-tray.tsx';
import { Button } from './button.tsx';
import { CellList } from './cell-list.tsx';
import { CitizenCard } from './citizen-card.tsx';
import { whereIs } from './citizen.ts';
import { announce } from './announce.ts';
import { FoodPanel } from './food-panel.tsx';
import { greyboxStep } from './greybox.ts';
import { BudgetPanel } from './budget-panel.tsx';
import { ChroniclePanel } from './chronicle-panel.tsx';
import { JobBoard } from './job-board.tsx';
import { IslandMap } from './island-map.tsx';
import { afterBuilding, draftOf, judgeDraft, LOOKING, tapTile } from './mode.ts';
import type { Mode } from './mode.ts';
import { PlacePanel } from './place-panel.tsx';
import { ResearchPanel } from './research-panel.tsx';
import { SavesPanel, whenText } from './saves-panel.tsx';
import type { Place } from './saves-panel.tsx';
import { ComparisonView } from './comparison-view.tsx';
import { ForecastView } from './forecast-view.tsx';
import { LaboratoryPanel } from './laboratory-panel.tsx';
import { overlayFor } from './overlays.ts';
import { WaterPanel } from './water-panel.tsx';
import { RivalPanel } from './rival-panel.tsx';
import { CampaignPanel } from './campaign-panel.tsx';
import { endingOf } from './campaign.ts';
import { emptiedReport } from './emptied.ts';
import { resetNews, victoryNames } from './victories.ts';
import { shortageCause } from './warnings.ts';
import { Guide } from './guide.tsx';
import { guideFor, parseGuideMemory } from './guidance.ts';
import type { GuideMemory } from './guidance.ts';
import { EmptiedScreen } from './emptied-screen.tsx';
import type { CampaignRecord, Settlement } from './campaign.ts';
import type { ForecastChoice } from './forecast-view.tsx';
import { download } from './download.ts';
import { SUMMARY_KEY } from './playtest.ts';
import type { Recorder } from './playtest.ts';
import { historyBookmarks } from './save-tree.ts';
import type { Preview } from './scene.ts';
import { TilePanel } from './tile-panel.tsx';
import { dryWarning, TopStrip } from './top-strip.tsx';
import { useKeys } from './keys.ts';
import { buildingNames, refusalText, workNames } from './words.ts';
import { activeProfile } from './profile.ts';
import { SettingsPanel } from './settings-panel.tsx';
import { applyContrast, loadSettings, saveSettings } from './settings.ts';
import type { Settings } from './settings.ts';
import { playing, SoundEngine } from './sound.ts';
import { mix, soundscape } from './sound-plan.ts';

const SEED = 'aurel';

interface Problem {
  readonly reason: string;
  /** Starting over replaces the saves, so it is offered only when nothing else is left. */
  readonly remedy: 'none' | 'load' | 'start';
}

/** Panels that are not about a place on the map. */
const OFF_MAP: ReadonlySet<Mode['kind']> = new Set(['food', 'water', 'saves', 'jobs', 'research', 'budget', 'chronicle', 'laboratory', 'rival', 'campaign', 'settings']);

function previewOf(world: World, mode: Mode): Preview | null {
  const draft = draftOf(world, mode);
  if (!draft) return null;
  const allowed = judgeDraft(world, draft).ok;
  if (draft.type === 'PlaceBuilding') return { site: { type: draft.recipe, tile: draft.tileId }, allowed };
  return draft.type === 'PlacePath' ? { site: { edge: draft.edge }, allowed } : null;
}

const selectedIn = (world: World, mode: Mode, cursor: TileId | null): TileId[] => {
  // GDD section 06: opening the job board outlines the vacancies on the map.
  if (mode.kind === 'jobs') return vacancies(world).map((v) => v.building.tileId);
  const chosen = mode.kind === 'look' || mode.kind === 'building' || mode.kind === 'citizen' ? mode.tile : mode.kind === 'path' ? mode.from : null;
  return [...new Set([chosen, cursor])].filter((tile) => tile !== null);
};

/** Keyboards and screen readers click a button without pressing a pointer. */
const byKeyboard = (event: { readonly detail: number }): boolean => event.detail === 0;

/** `database` names where saves are kept, so a test can bring its own. */
/** Phase 9 Task 2: a campaign's record, how to found its next settlement, and how to read an earlier one. */
export interface CampaignLink {
  readonly record: CampaignRecord;
  /** Founds the next settlement from this one as it ended. */
  readonly onFound: (world: World) => void;
  readonly read: (settlement: Settlement) => Promise<SettlementRead>;
}

export function App({ database, opening, recorder, onLeave, campaign, founding }: {
  readonly database?: string; readonly opening?: Opening;
  readonly campaign?: CampaignLink;
  /** Phase 9 Task 3: a campaign's later settlement starts among the ruins of the one before. */
  readonly founding?: Founding;
  /** Phase 9 Task 1: back to the new-game screen. */
  readonly onLeave?: () => void;
  /** Phase 6 Task 12: the playtest's session summary, kept only with consent. */
  readonly recorder?: Recorder | null;
}) {
  const link = useRef<SimLink | null>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [mode, setMode] = useState<Mode>(LOOKING);
  const [speed, setSpeed] = useState<Speed | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const [cursor, setCursor] = useState<TileId | null>(null);
  /** One citizen kept in view (GDD section 04). The pin belongs to this screen, not to the island. */
  const [pinned, setPinned] = useState<CitizenId | null>(null);
  /** What a screen reader says next. Each event goes here once (GDD section 06). */
  const [said, setSaid] = useState('');
  /** The button that opened the panel, which gets the focus back. */
  const opener = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLElement>(null);
  const lastSpeed = useRef<Speed>(1);
  const [entries, setEntries] = useState<readonly SaveEntry[] | null>(null);
  const [startingOver, setStartingOver] = useState(false);
  /** Civilarium 1.1 Task 3: the zero-residents screen can be put aside to look at the island; it returns on a new load. */
  const [emptiedHidden, setEmptiedHidden] = useState(false);
  /** Phase 9 Task 4: the settings, kept on this device, and the sound, started at the first press of Play. */
  const [settings, setSettings] = useState<Settings>(() => loadSettings(localStorage));
  const sound = useRef<SoundEngine | null>(null);
  /** Civilarium 1.1 Task 5: what this island's guidance remembers, kept on this device beside its saves' name. */
  const guideKey = `civilarium-guide:${database ?? 'civilarium'}`;
  const [guideMemory, setGuideMemory] = useState<GuideMemory>(() => parseGuideMemory(localStorage.getItem(guideKey)));
  const remember = useCallback((next: GuideMemory) => { setGuideMemory(next); localStorage.setItem(guideKey, JSON.stringify(next)); }, [guideKey]);
  useEffect(() => { if (mode.kind === 'citizen' && !guideMemory.met) remember({ ...guideMemory, met: true }); }, [mode.kind, guideMemory, remember]);
  /** The bell's words, and for a shortage the staple whose panel it offers (Civilarium 1.1 Task 6). */
  const [caption, setCaption] = useState<{ readonly words: string; readonly staple: 'food' | 'water' | null } | null>(null);
  useEffect(() => () => { sound.current?.close(); sound.current = null; playing.engine = null; }, []);
  /** A warning bell, and its caption, shown whether or not sound is on (decision 3). */
  const ring = useCallback((words: string, staple: 'food' | 'water' | null = null) => {
    sound.current?.bell();
    setCaption({ words, staple });
  }, []);
  // Phase 6 Task 12: with consent, every input and world change goes into the summary, kept on this device only.
  useEffect(() => {
    if (!recorder) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    document.addEventListener('pointerdown', (event) => {
      const kind = event.pointerType === 'touch' || event.pointerType === 'pen' ? event.pointerType : 'mouse';
      recorder.input(performance.now(), kind);
    }, { signal, capture: true });
    document.addEventListener('keydown', () => { recorder.input(performance.now(), 'keyboard'); }, { signal, capture: true });
    return () => { controller.abort(); };
  }, [recorder]);
  const kept = useRef('');
  useEffect(() => {
    if (!recorder || !world) return;
    const now = performance.now();
    recorder.world(world, now);
    const text = JSON.stringify(recorder.summary(now));
    if (text !== kept.current) { kept.current = text; localStorage.setItem(SUMMARY_KEY, text); }
  }, [recorder, world]);
  /** Phase 6 Task 8: set while a save from other rules is open, with where it is kept. */
  const [readOnly, setReadOnly] = useState<{ readonly rulesVersion: string; readonly branchId: string; readonly slot: number } | null>(null);
  const [picked, setPicked] = useState<readonly Place[]>([]);
  const [comparison, setComparison] = useState<Comparison | null>(null);
  const [progress, setProgress] = useState<{ readonly jobId: number; readonly done: number; readonly total: number; readonly canceled?: true } | null>(null);
  const job = useRef(0);
  // Phase 7 Task 7: the lab worker, opened at the first forecast, and what it is doing.
  const lab = useRef<LabLink | null>(null);
  const [forecastFrom, setForecastFrom] = useState<{ readonly place: Place; readonly label: string } | null>(null);
  const [forecastRun, setForecastRun] = useState<ForecastRun | null>(null);
  const [forecastProgress, setForecastProgress] = useState<{ readonly done: number; readonly total: number; readonly canceled?: true } | null>(null);
  const forecastJob = useRef(0);
  /** Decision 1: each save numbers its forecasts, so the first from a save always has the same seed. */
  const forecastNumbers = useRef(new Map<string, number>());
  useEffect(() => () => { lab.current?.close(); lab.current = null; }, [database]);
  const startForecast = (place: Place, choice: ForecastChoice): void => {
    lab.current ??= openLab((packet) => {
      if (packet.type === 'Fault') {
        if (packet.jobId === forecastJob.current || packet.jobId === -1) { setForecastProgress(null); setRefusal(`The forecast could not run: ${packet.message}.`); }
        return;
      }
      if (packet.type === 'Progress') { if (packet.jobId === forecastJob.current) setForecastProgress(packet); return; }
      if (packet.run.jobId === forecastJob.current) setForecastRun(packet.run);
    }, database);
    const key = `${place.branchId}:${place.slot}`;
    const forecastNumber = (forecastNumbers.current.get(key) ?? 0) + 1;
    forecastNumbers.current.set(key, forecastNumber);
    forecastJob.current += 1;
    setForecastRun(null);
    setForecastProgress({ done: 0, total: choice.paths });
    lab.current.send({ type: 'Forecast', jobId: forecastJob.current, place, forecastNumber, ...choice });
  };
  const [lineage, setLineage] = useState<{ readonly branches: readonly Branch[]; readonly current: string } | null>(null);
  /** The player has asked for an earlier save, and it is still loading. */
  const goingBack = useRef(false);
  /** Phase 9 Task 2: the settlement's last save is being written; once it is, the next settlement is founded. */
  const foundingNext = useRef(false);
  const foundRef = useRef(campaign?.onFound);
  foundRef.current = campaign?.onFound;
  /** The world's revision at the last save asked for here. Saving the same state again would only push out an older save. */
  const saved = useRef(-1);

  useEffect(() => {
    const sim = openSimulation((packet) => {
      switch (packet.type) {
        case 'Fault':
          if (packet.message.startsWith(AUTOSAVE_STOPPED)) setUnsaved(true);
          // A first visit has nothing to restore.
          else if (!sim.world && packet.message === NO_SAVED_GAME) sim.init(SEED, opening, founding);
          else if (goingBack.current && !packet.fatal) {
            goingBack.current = false;
            setRefusal(`That save could not be opened: ${packet.message}.`);
          } else if (packet.fatal || !sim.world) setProblem({ reason: packet.message, remedy: sim.world ? 'load' : 'start' });
          // WCAG 3.3.1 (Phase 6 Task 11): anything else the worker could not do, an import or a delete, is said.
          else setRefusal(`That could not be done: ${packet.message}.`);
          return;
        case 'Held':
          // Phase 8 decision 4: the worker stopped before the year's close; the review is in the water panel.
          setSpeed(null);
          setMode({ kind: 'water' });
          setSaid('The year is closing. The island is paused for the water review: choose, then play on.');
          ring('The year is closing. The water review waits for your choice.');
          return;
        case 'Ready':
          // GDD section 02: a game starts paused, and so does a loaded one. Its save has just been made or read.
          setReadOnly(packet.readOnly ?? null);
          setProblem(null);
          setSpeed(null);
          setUnsaved(false);
          saved.current = packet.revision;
          if (goingBack.current) {
            setMode(LOOKING);
            opener.current?.focus();
          }
          return;
        case 'FullState':
          if (goingBack.current) setSaid(`Back on ${whenText(packet.world.tick)}, paused.`);
          goingBack.current = false;
          setWorld(sim.world);
          return;
        case 'Progress':
          if (packet.jobId === job.current) setProgress(packet);
          break;
        case 'Exported':
          download(packet.fileName, packet.text);
          setSaid(`Exported ${packet.fileName}.`);
          break;
        case 'Comparison':
          if (packet.comparison.jobId === job.current) setComparison(packet.comparison);
          break;
        case 'Saves':
          // Storage answers in order, so the list comes after the last save is written.
          if (foundingNext.current && sim.world) { foundingNext.current = false; foundRef.current?.(sim.world); return; }
          setLineage(packet.branches);
          setEntries(packet.entries);
          return;
        case 'Reject':
          setRefusal(refusalText(packet.reason));
          setSaid(refusalText(packet.reason));
          return;
        default:
          if (packet.type === 'Delta') activeProfile?.packet(packet.lag);
          setWorld(sim.world);
      }
    }, database);
    if (activeProfile) {
      const profile = activeProfile;
      // TDD section 10: read locally, by the profiling script or from the console.
      Object.assign(window, {
        civilariumProfile: () => profile.summary(performance.now(), sim.world ? new TextEncoder().encode(canonicalText(sim.world)).length : 0),
      });
    }
    link.current = sim;
    sim.restore({ replay: true });
    return () => { sim.close(); };
  }, [database, opening, founding]);

  const pauseAndSave = useCallback(() => {
    const sim = link.current;
    setSpeed(null);
    if (!sim?.world) return;
    sim.pause();
    if (sim.world.revision === saved.current) return;
    saved.current = sim.world.revision;
    // If this one fails too, its Fault brings the warning back.
    setUnsaved(false);
    sim.checkpoint();
  }, []);

  useEffect(() => {
    const hidden = () => { if (document.visibilityState === 'hidden') pauseAndSave(); };
    document.addEventListener('visibilitychange', hidden);
    return () => { document.removeEventListener('visibilitychange', hidden); };
  }, [pauseAndSave]);

  const changeSpeed = (next: Speed | null): void => {
    if (next === null) pauseAndSave();
    else {
      // Browsers allow sound only after the player does something; pressing Play is the first such thing.
      if (!sound.current && typeof AudioContext !== 'undefined') {
        sound.current = new SoundEngine();
        playing.engine = sound.current;
      }
      if (mode.kind === 'saves') close();
      link.current?.setSpeed(next);
      lastSpeed.current = next;
      setSpeed(next);
    }
  };
  const send = (command: CommandContent): void => {
    setRefusal(null);
    link.current?.queue(command);
  };
  const go = (next: Mode): void => {
    setRefusal(null);
    setMode(next);
  };

  /** Opening anything by keyboard also opens the list of cells, because the map itself needs a pointer. */
  const begin = (next: Mode, event: { readonly detail: number; readonly currentTarget: HTMLElement }): void => {
    opener.current = event.currentTarget;
    const onMap = !OFF_MAP.has(next.kind);
    if (byKeyboard(event) && onMap) setListOpen(true);
    if (!onMap) setListOpen(false);
    go(next);
  };
  const close = (): void => {
    const inside = panel.current?.contains(document.activeElement) ?? false;
    setListOpen(false);
    go(LOOKING);
    if (inside) opener.current?.focus();
  };

  const openSaves = (event: { readonly detail: number; readonly currentTarget: HTMLElement }): void => {
    if (mode.kind === 'saves') { close(); return; }
    // Only a pause: saving now could push out the very save the player came for. Hiding the page still saves.
    link.current?.pause();
    setSpeed(null);
    setEntries(null);
    link.current?.listSaves();
    begin({ kind: 'saves' }, event);
  };
  const goBack = (tick: Tick, place: Place): void => {
    setRefusal(null);
    goingBack.current = true;
    link.current?.restore({ tick, replay: true, ...place });
  };

  const draft = world && draftOf(world, mode);
  const answer = world && draft ? judgeDraft(world, draft) : null;
  const confirm = (): void => {
    if (!draft || !answer?.ok) return;
    const work = mode.kind === 'building' ? mode.type : 'path';
    send(draft);
    setSaid(`${workNames[work]} planned.`);
    setMode(afterBuilding(mode));
  };
  useKeys({
    // Space always means pause, so pressing it after clicking a speed does not press that button again.
    pause: () => { if (world && problem === null) changeSpeed(speed === null ? lastSpeed.current : null); },
    confirm, cancel: close,
  }, settings.keys);
  useEffect(() => { applyContrast(settings.contrast); }, [settings.contrast]);

  const verdict = answer && (answer.ok ? 'This can be built here.' : refusalText(answer.reason, mode.kind === 'building' ? mode.type : undefined));
  useEffect(() => { if (verdict !== null) setSaid(verdict); }, [verdict]);
  // Each life event and warning is said once (GDD section 06). The first shortage of the island's life pauses it (GDD
  // section 02), and a world loaded with shortages behind it has had its first crisis already.
  const heard = useRef<{ events: number; dry: boolean; shortages: number; ended: string | null; people: number; victory: World['victory'] } | null>(null);
  useEffect(() => {
    if (!world) return;
    const last = heard.current;
    const now = { events: world.events.at(-1)?.id ?? 0, dry: dryWarning(world) !== null, shortages: world.shortages.length, ended: campaign ? endingOf(world)?.how ?? null : null, people: population(world), victory: world.victory };
    heard.current = now;
    if (!last) return;
    const lines = announce(world, last.events);
    // Civilarium 1.1 Task 4: a streak that ends is said once, with the condition that failed.
    lines.push(...resetNews(last.victory, world.victory));
    if (now.dry && !last.dry) lines.push(dryWarning(world) ?? '');
    // Phase 9 Task 4: the warnings among them ring the bell, once each, with a caption.
    const bells: string[] = [];
    if (now.dry && !last.dry) bells.push(`The dry season starts in ${dryOutlook(world)?.daysUntil ?? 30} days.`);
    // Phase 9 Task 2: a campaign's settlement that ends is told how the campaign goes on.
    const ended = campaign ? endingOf(world) : null;
    if (ended && ended.how !== last.ended) {
      lines.push(`${ended.how === 'won' ? 'A victory is won' : 'The settlement has died out'}. The campaign can go on: settlement ${(campaign?.record.settlements.length ?? 0) + 1} can be founded from the Campaign panel.`);
      if (ended.how === 'died-out') bells.push('The settlement has died out.');
    }
    // Civilarium 1.1 Task 6: the first shortage's bell says why, from the ledger, and offers its panel and the job board.
    let staple: 'food' | 'water' | null = null;
    if (last.shortages === 0 && now.shortages > 0) {
      pauseAndSave();
      const missed = world.shortages[0]?.commodity === 'water' ? 'water' : 'food';
      const why = shortageCause(world, missed);
      lines.push(`The village has gone without ${missed} for the first time. The island is paused. ${why}`);
      bells.push(`The village has gone without ${missed}. ${why}`);
      staple = missed;
    }
    // Civilarium 1.1 Task 6: a victory rings the bell once and names the win.
    const won = world.victory.won;
    if (won && !last.victory.won) {
      const news = `${victoryNames[won.victory]} is won, after 360 days held. Free play goes on.`;
      if (!campaign) lines.push(news);
      bells.push(news);
    }
    // Civilarium 1.1 Task 3: the last resident gone pauses the island for the zero-residents screen.
    if (last.people > 0 && now.people === 0) {
      pauseAndSave();
      setEmptiedHidden(false);
      if (!campaign) bells.push('No one is left on the island.');
    }
    if (lines.length > 0) setSaid(lines.join(' '));
    if (bells.length > 0) ring(bells.join(' '), staple);
  }, [world, pauseAndSave, campaign, ring]);
  // The ambience follows the speed and the season; the sliders and the mute apply at once.
  useEffect(() => {
    if (world) sound.current?.set(mix(settings, soundscape(world, speed)));
  }, [world, speed, settings]);
  /** The greybox build's own two commands, each sent once (PHASE-2, GDD section 08). */
  const greybox = useRef(opening === 'greybox' ? new Set<string>() : null);
  useEffect(() => {
    const step = world && greybox.current && greyboxStep(world);
    if (!step || greybox.current?.has(step.type)) return;
    greybox.current?.add(step.type);
    link.current?.queue(step);
  }, [world]);
  const newest = world?.buildings.at(-1);
  const known = useRef<number | null>(null);
  useEffect(() => {
    if (!newest) return;
    if (known.current !== null && newest.id > known.current) setSaid(`${buildingNames[newest.type]} finished.`);
    known.current = newest.id;
  }, [newest]);

  /** Opens a citizen's card where they are now. */
  const showCitizen = (citizen: CitizenId): void => {
    if (!world) return;
    go({ kind: 'citizen', citizen, tile: whereIs(world, citizen) });
  };
  const pinnedName = world && pinned !== null ? world.citizens.find((c) => c.id === pinned)?.name ?? null : null;

  /** Phase 9 Task 2: the settlement's last state is saved first, so its chronicle ends where play stopped. */
  const foundNext = (): void => {
    const sim = link.current;
    if (!world || !endingOf(world) || !sim) return;
    foundingNext.current = true;
    setSpeed(null);
    sim.pause();
    sim.checkpoint();
    sim.listSaves();
  };
  const emptied = world && !emptiedHidden && problem === null ? emptiedReport(world) : null;
  const guide = world && settings.guidance && problem === null && !emptied ? guideFor(world, guideMemory) : null;

  const panelOpen = mode.kind !== 'look' || mode.tile !== null || listOpen;
  // Civilarium 1.1 Task 6: a panel stands below the strip however many rows it wraps to, and below the bell's caption,
  // so it never covers a reading. The strip's bottom edge is kept in --strip-bottom for the stylesheet.
  const shell = useRef<HTMLElement>(null);
  const hasWorld = world !== null;
  const hasCaption = caption !== null;
  useLayoutEffect(() => {
    const header = shell.current?.querySelector<HTMLElement>('.strip');
    if (!header) return undefined;
    const place = (): void => { document.documentElement.style.setProperty('--strip-bottom', `${header.getBoundingClientRect().bottom}px`); };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(header);
    const above = shell.current?.querySelector('.caption');
    if (above) watch.observe(above);
    return () => { watch.disconnect(); };
  }, [hasWorld, hasCaption]);
  return (
    <main ref={shell}>
      {caption !== null && (
        // Phase 9 Task 4: the bell's caption, at the top of the screen for those who cannot hear it. The status
        // region below says it aloud.
        <section className="caption" aria-label="Caption">
          <p><b>Warning bell.</b> {caption.words}</p>
          {caption.staple !== null && world && (
            <>
              <Button onClick={(event) => { if (caption.staple) begin({ kind: caption.staple }, event); }}>{caption.staple === 'food' ? 'Open Food' : 'Open Water'}</Button>
              <Button onClick={(event) => { begin({ kind: 'jobs' }, event); }}>Open the Job board</Button>
            </>
          )}
          <Button className="dismiss" aria-label="Dismiss the caption" onClick={() => { setCaption(null); }}>×</Button>
        </section>
      )}
      {world && (
        <>
          <TopStrip
            world={world} speed={speed} lag={link.current?.lag ?? 0} foodOpen={mode.kind === 'food'}
            savesOpen={mode.kind === 'saves'} onSaves={openSaves}
            warning={unsaved ? 'Saving has stopped. Progress since the last save may be lost. Pause to try again.' : null}
            onExport={() => { link.current?.exportSave(); }}
            onFood={(event) => { if (mode.kind === 'food') close(); else begin({ kind: 'food' }, event); }} onSpeed={changeSpeed}
            pinned={pinnedName}
            jobsOpen={mode.kind === 'jobs'}
            onJobs={(event) => { if (mode.kind === 'jobs') close(); else begin({ kind: 'jobs' }, event); }}
            researchOpen={mode.kind === 'research'}
            onResearch={(event) => { if (mode.kind === 'research') close(); else begin({ kind: 'research' }, event); }}
            budgetOpen={mode.kind === 'budget'}
            onBudget={(event) => { if (mode.kind === 'budget') close(); else begin({ kind: 'budget' }, event); }}
            waterOpen={mode.kind === 'water'}
            onWater={(event) => { if (mode.kind === 'water') close(); else begin({ kind: 'water' }, event); }}
            settingsOpen={mode.kind === 'settings'}
            onSettings={(event) => { if (mode.kind === 'settings') close(); else begin({ kind: 'settings' }, event); }}
            hasCampaign={campaign !== undefined}
            campaignOpen={mode.kind === 'campaign'}
            onCampaign={(event) => { if (mode.kind === 'campaign') close(); else begin({ kind: 'campaign' }, event); }}
            hasRival={world.rival !== undefined}
            rivalOpen={mode.kind === 'rival'}
            onRival={(event) => { if (mode.kind === 'rival') close(); else begin({ kind: 'rival' }, event); }}
            laboratoryOpen={mode.kind === 'laboratory'}
            onLaboratory={(event) => { if (mode.kind === 'laboratory') close(); else begin({ kind: 'laboratory' }, event); }}
            chronicleOpen={mode.kind === 'chronicle'}
            onChronicle={(event) => {
              if (mode.kind === 'chronicle') { close(); return; }
              link.current?.listSaves();
              begin({ kind: 'chronicle' }, event);
            }}
            onFind={(event) => {
              if (pinned === null) return;
              opener.current = event.currentTarget;
              showCitizen(pinned);
              const place = whereIs(world, pinned);
              setSaid(place === null ? `${pinnedName ?? 'They'} cannot be found on the map.` : `Showing ${pinnedName ?? 'them'}.`);
            }}
          />
          {guide !== null && !panelOpen && (
            <Guide
              id={guide}
              onDismiss={() => { remember({ ...guideMemory, dismissed: [...guideMemory.dismissed, guide] }); }}
              onHide={() => { const next = { ...settings, guidance: false }; setSettings(next); saveSettings(localStorage, next); setSaid('Guidance hidden. Settings can show it again.'); }}
            />
          )}
          <IslandMap
            world={world} selected={selectedIn(world, mode, cursor)} cursor={cursor} panel={panel} listOpen={listOpen} preview={previewOf(world, mode)} paused={speed === null}
            motion={settings.motion}
            overlay={panelOpen ? overlayFor(mode.kind, world) : null}
            onList={(event) => {
              if (listOpen) { close(); return; }
              opener.current = event.currentTarget;
              if (OFF_MAP.has(mode.kind)) go(LOOKING);
              setListOpen(true);
            }}
            onSelect={(tile) => { go(tapTile(world, mode, tile)); }}
            onProblem={(reason) => { setProblem({ reason, remedy: 'none' }); }}
          />
          <BuildTray
            world={world} chosen={mode.kind === 'building' ? mode.type : mode.kind === 'path' ? 'path' : null}
            onChoose={(type, event) => { begin(type === 'path' ? { kind: 'path', from: null, to: null } : { kind: 'building', type, tile: null }, event); }}
          />
          {panelOpen && (
            <section className={mode.kind === 'research' ? 'panel research' : 'panel'} aria-label="Details" ref={panel}>
              {mode.kind === 'food' && <FoodPanel world={world} />}
              {mode.kind === 'water' && <WaterPanel world={world} onCommand={send} />}
              {mode.kind === 'rival' && <RivalPanel world={world} />}
              {mode.kind === 'settings' && (
                <SettingsPanel
                  settings={settings} started={sound.current !== null} systemReduces={matchMedia('(prefers-reduced-motion: reduce)').matches}
                  onChange={(next) => { setSettings(next); saveSettings(localStorage, next); }}
                />
              )}
              {mode.kind === 'campaign' && campaign && (
                <CampaignPanel
                  record={campaign.record} world={world} read={campaign.read}
                  onFound={foundNext}
                />
              )}
              {mode.kind === 'saves' && (
                <SavesPanel
                  entries={entries} lineage={lineage} onOpen={goBack}
                  {...(onLeave ? { onLeave } : {})}
                  onBookmark={(name) => { recorder?.bookmark(); link.current?.bookmark(name); link.current?.listSaves(); }}
                  {...(recorder ? { onExportSummary: () => { download('civilarium-playtest-summary.json', JSON.stringify(recorder.summary(performance.now()), null, 2)); } } : {})}
                  onDelete={({ branchId, slot }) => {
                    setPicked((now) => now.filter((p) => p.branchId !== branchId || p.slot !== slot));
                    link.current?.deleteSave(branchId, slot);
                  }}
                  picked={picked}
                  onExport={(place) => { link.current?.exportSave(place); }}
                  onForecast={(place, label) => {
                    setForecastFrom({ place, label });
                    setForecastRun(null);
                    setForecastProgress(null);
                  }}
                  onImport={(text) => { link.current?.importSave(text); }}
                  onPick={(place) => {
                    setPicked((now) => (now.some((p) => p.branchId === place.branchId && p.slot === place.slot)
                      ? now.filter((p) => p.branchId !== place.branchId || p.slot !== place.slot)
                      : [...now, place].slice(-2)));
                  }}
                  onCompare={() => {
                    const [a, b] = picked;
                    if (!a || !b || !link.current) return;
                    setComparison(null);
                    setProgress({ jobId: 0, done: 0, total: 4 });
                    job.current = link.current.compare(a, b);
                  }}
                >
                  <ComparisonView comparison={comparison} progress={progress} onCancel={() => { link.current?.cancelJob(job.current); }} />
                  {forecastFrom && (
                    <ForecastView
                      from={forecastFrom.label} progress={forecastProgress} run={forecastRun}
                      onStart={(choice) => { startForecast(forecastFrom.place, choice); }}
                      onCancel={() => { lab.current?.send({ type: 'CancelJob', jobId: forecastJob.current }); }}
                      onExport={(run) => {
                        const { fileName, text } = forecastFile(run, forecastFrom.label);
                        download(fileName, text);
                        setSaid(`Exported ${fileName}.`);
                      }}
                    />
                  )}
                </SavesPanel>
              )}
              {mode.kind === 'jobs' && <JobBoard world={world} onCommand={send} />}
              {mode.kind === 'research' && <ResearchPanel world={world} onCommand={send} />}
              {mode.kind === 'budget' && <BudgetPanel world={world} onCommand={send} />}
              {mode.kind === 'laboratory' && <LaboratoryPanel world={world} onForecasts={(event) => { begin({ kind: 'saves' }, event); }} />}
              {mode.kind === 'chronicle' && (
                <ChroniclePanel
                  world={world} onCitizen={showCitizen} onOpen={goBack}
                  bookmarks={entries && lineage ? historyBookmarks(lineage.branches, entries, lineage.current, world.tick) : []}
                />
              )}
              {mode.kind === 'look' && mode.tile !== null && <TilePanel world={world} tile={mode.tile} onCommand={send} onCitizen={showCitizen} onBoard={() => { go({ kind: 'jobs' }); }} />}
              {mode.kind === 'citizen' && (
                <CitizenCard
                  world={world} citizen={mode.citizen} pinned={pinned === mode.citizen} onFollow={(next) => { setPinned(next); showCitizen(next); }}
                  onPin={(next) => { setPinned(next); setSaid(next === null ? 'Unpinned.' : 'Pinned.'); }}
                />
              )}
              {(mode.kind === 'building' || mode.kind === 'path') && (
                <PlacePanel
                  world={world} mode={mode} keys={listOpen} onCancel={close} onBuild={confirm}
                />
              )}
              {refusal !== null && <p className="refusal" role="alert">{refusal}</p>}
              {listOpen && !OFF_MAP.has(mode.kind) && (
                <CellList
                  world={world} mode={mode} onPoint={setCursor} onConfirm={confirm} keys={settings.keys}
                  onChoose={(tile) => { go(tapTile(world, mode, tile)); }}
                />
              )}
              <Button className="close" aria-label="Close" onClick={close}>×</Button>
            </section>
          )}
        </>
      )}
      {emptied && (
        <EmptiedScreen
          report={emptied}
          onSaves={(event) => { setEmptiedHidden(true); openSaves(event); }}
          onRestart={() => { setEmptiedHidden(false); link.current?.init(SEED, opening, founding); }}
          {...(campaign ? { onFound: foundNext } : {})}
          onClose={() => { setEmptiedHidden(true); }}
        />
      )}
      <p className="spoken" role="status">{said}</p>
      {readOnly && (
        <section className="read-only" aria-label="Read-only save">
          <p>This save was made under rules {readOnly.rulesVersion}. You can look at it and compare it, but not play it under these rules.</p>
          <Button onClick={() => { link.current?.continueUnderRules({ branchId: readOnly.branchId, slot: readOnly.slot }); }}>
            Continue under these rules
          </Button>
          <p>This starts a new branch; the old save stays as it was.</p>
        </section>
      )}
      {problem !== null && (
        <section className="problem" role="alert">
          <h2>{problem.remedy === 'load' ? 'The island stopped' : 'The island could not be opened'}</h2>
          <p>Reason: {problem.reason}.</p>
          {problem.remedy === 'load' && (
            <Button onClick={() => { link.current?.restore(); }}>Load the last save</Button>
          )}
          {problem.remedy === 'start' && (startingOver ? (
            // Phase 6 Task 4: removing saves always asks first, and starting over removes every one.
            <div className="confirm" role="group" aria-label="Start a new island?">
              <p>Every branch, bookmark and save of this island will be deleted. They cannot be got back.</p>
              <Button className="danger" onClick={() => { setStartingOver(false); link.current?.init(SEED, opening, founding); }}>Delete them and start</Button>
              <Button ref={(button) => { button?.focus(); }} onClick={() => { setStartingOver(false); }}>Keep them</Button>
            </div>
          ) : <>
            <Button onClick={() => { setStartingOver(true); }}>Start a new island</Button>
            <p>This replaces the saved one, after asking.</p>
          </>)}
        </section>
      )}
    </main>
  );
}

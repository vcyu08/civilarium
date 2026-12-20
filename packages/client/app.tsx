import type { World } from '@civilarium/contracts';
import { AUTOSAVE_STOPPED, NO_SAVED_GAME, openSimulation } from '@civilarium/runtime/messages';
import type { CommandContent, SimLink, Speed } from '@civilarium/runtime/messages';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BuildTray } from './build-tray.tsx';
import { FoodPanel } from './food-panel.tsx';
import { IslandMap } from './island-map.tsx';
import { afterBuilding, draftOf, judgeDraft, LOOKING, tapTile } from './mode.ts';
import type { Mode } from './mode.ts';
import { PlacePanel } from './place-panel.tsx';
import type { Preview } from './scene.ts';
import { TilePanel } from './tile-panel.tsx';
import { TopStrip } from './top-strip.tsx';
import { refusalText } from './words.ts';

const SEED = 'aurel';

interface Problem {
  readonly reason: string;
  /** Starting over replaces the saves, so it is offered only when nothing else is left. */
  readonly remedy: 'none' | 'load' | 'start';
}

function previewOf(world: World, mode: Mode): Preview | null {
  const draft = draftOf(world, mode);
  if (!draft) return null;
  const allowed = judgeDraft(world, draft).ok;
  if (draft.type === 'PlaceBuilding') return { site: { type: draft.recipe, tile: draft.tileId }, allowed };
  return draft.type === 'PlacePath' ? { site: { edge: draft.edge }, allowed } : null;
}

const selectedIn = (mode: Mode) =>
  (mode.kind === 'look' || mode.kind === 'building' ? mode.tile : mode.kind === 'path' ? mode.from : null);

/** `database` names where saves are kept, so a test can bring its own. */
export function App({ database }: { readonly database?: string }) {
  const link = useRef<SimLink | null>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [mode, setMode] = useState<Mode>(LOOKING);
  const [speed, setSpeed] = useState<Speed | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  /** The world's revision at the last save asked for here. Saving the same state again would only push out an older save. */
  const saved = useRef(-1);

  useEffect(() => {
    const sim = openSimulation((packet) => {
      switch (packet.type) {
        case 'Fault':
          if (packet.message.startsWith(AUTOSAVE_STOPPED)) setUnsaved(true);
          // A first visit has nothing to restore.
          else if (!sim.world && packet.message === NO_SAVED_GAME) sim.init(SEED);
          else if (packet.fatal || !sim.world) setProblem({ reason: packet.message, remedy: sim.world ? 'load' : 'start' });
          return;
        case 'Ready':
          // GDD section 02: a game starts paused, and so does a loaded one. Its save has just been made or read.
          setProblem(null);
          setSpeed(null);
          setUnsaved(false);
          saved.current = packet.revision;
          return;
        case 'Reject':
          setRefusal(refusalText(packet.reason));
          return;
        default:
          setWorld(sim.world);
      }
    }, database);
    link.current = sim;
    sim.restore({ replay: true });
    return () => { sim.close(); };
  }, [database]);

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
      link.current?.setSpeed(next);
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

  const draft = world && draftOf(world, mode);
  return (
    <main>
      {world && (
        <>
          <TopStrip
            world={world} speed={speed} lag={link.current?.lag ?? 0} foodOpen={mode.kind === 'food'}
            warning={unsaved ? 'Saving has stopped. Progress since the last save may be lost. Pause to try again.' : null}
            onFood={() => { go(mode.kind === 'food' ? LOOKING : { kind: 'food' }); }} onSpeed={changeSpeed}
          />
          <IslandMap
            world={world} selected={selectedIn(mode)} preview={previewOf(world, mode)} paused={speed === null}
            onSelect={(tile) => { go(tapTile(world, mode, tile)); }}
            onProblem={(reason) => { setProblem({ reason, remedy: 'none' }); }}
          />
          <BuildTray
            world={world} chosen={mode.kind === 'building' ? mode.type : mode.kind === 'path' ? 'path' : null}
            onChoose={(type) => { go(type === 'path' ? { kind: 'path', from: null, to: null } : { kind: 'building', type, tile: null }); }}
          />
          {(mode.kind !== 'look' || mode.tile !== null) && (
            <section className="panel" aria-live="polite">
              {mode.kind === 'food' && <FoodPanel world={world} />}
              {mode.kind === 'look' && mode.tile !== null && <TilePanel world={world} tile={mode.tile} onCommand={send} />}
              {(mode.kind === 'building' || mode.kind === 'path') && (
                <PlacePanel
                  world={world} mode={mode} onCancel={() => { go(LOOKING); }}
                  onBuild={() => { if (draft) { send(draft); setMode(afterBuilding(mode)); } }}
                />
              )}
              {refusal !== null && <p className="refusal" role="alert">{refusal}</p>}
              <button type="button" className="close" aria-label="Close" onClick={() => { go(LOOKING); }}>×</button>
            </section>
          )}
        </>
      )}
      {problem !== null && (
        <section className="problem" role="alert">
          <h2>{problem.remedy === 'load' ? 'The island stopped' : 'The island could not be opened'}</h2>
          <p>Reason: {problem.reason}.</p>
          {problem.remedy === 'load' && (
            <button type="button" onClick={() => { link.current?.restore(); }}>Load the last save</button>
          )}
          {problem.remedy === 'start' && <>
            <button type="button" onClick={() => { link.current?.init(SEED); }}>Start a new island</button>
            <p>This replaces the saved one.</p>
          </>}
        </section>
      )}
    </main>
  );
}

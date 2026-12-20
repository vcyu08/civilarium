import type { TileId, World } from '@civilarium/contracts';
import { NO_SAVED_GAME, openSimulation } from '@civilarium/runtime/messages';
import type { SimLink } from '@civilarium/runtime/messages';
import { useEffect, useRef, useState } from 'react';
import { describeTile } from './describe.ts';
import { IslandMap } from './island-map.tsx';

const SEED = 'aurel';

interface Problem {
  readonly reason: string;
  /** Starting over replaces the saves, so it is offered only when nothing else is left. */
  readonly remedy: 'none' | 'load' | 'start';
}

export function App() {
  const link = useRef<SimLink | null>(null);
  const [world, setWorld] = useState<World | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [selected, setSelected] = useState<TileId | null>(null);

  useEffect(() => {
    const sim = openSimulation((packet) => {
      if (packet.type === 'Fault') {
        // A first visit has nothing to restore.
        if (!sim.world && packet.message === NO_SAVED_GAME) sim.init(SEED);
        else if (packet.fatal || !sim.world) setProblem({ reason: packet.message, remedy: sim.world ? 'load' : 'start' });
        return;
      }
      if (packet.type === 'FullState') {
        setProblem(null);
        // Task 14 adds the speed controls. Until then the island simply runs.
        sim.setSpeed(1);
      }
      setWorld(sim.world);
    });
    link.current = sim;
    sim.restore({ replay: true });
    return () => { sim.close(); };
  }, []);

  const shown = world && selected !== null ? describeTile(world, selected) : null;
  return (
    <main>
      {world && <IslandMap world={world} selected={selected} onSelect={setSelected} onProblem={(reason) => { setProblem({ reason, remedy: 'none' }); }} />}
      <section className="inspector" aria-live="polite" hidden={!shown}>
        {shown && <>
          <h2>{shown.title}</h2>
          <ul>{shown.lines.map((line) => <li key={line}>{line}</li>)}</ul>
          <button type="button" aria-label="Close" onClick={() => { setSelected(null); }}>×</button>
        </>}
      </section>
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

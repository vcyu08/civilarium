import { useState } from 'react';
import { App } from './app.tsx';
import { Button } from './button.tsx';
import { Recorder } from './playtest.ts';

// Phase 6 Task 12 (decision 9, GDD section 08: "Collect local session summaries only with consent"). In playtest mode
// this is the first thing on screen, and the game does not start until it is answered.

export function PlaytestGate({ database }: { readonly database?: string }) {
  const [answer, setAnswer] = useState<{ readonly recorder: Recorder | null } | null>(null);
  if (answer) return <App {...(database === undefined ? {} : { database })} recorder={answer.recorder} />;
  return (
    <main className="consent-page">
      <section className="consent" role="dialog" aria-modal="true" aria-labelledby="consent-title">
        <h2 id="consent-title">Before you play</h2>
        <p>This is a playtest. If you agree, the game keeps a short summary of this session on this device:</p>
        <ul>
          <li>how long it took to place your first building,</li>
          <li>what happened to the village in the first dry season,</li>
          <li>how many branches and bookmarks you tried, and</li>
          <li>how many minutes you were active.</li>
        </ul>
        <p>Nothing else is recorded, and nothing is sent anywhere. Only you can export the summary, from the Day panel.</p>
        <Button ref={(button) => { button?.focus(); }} onClick={() => { setAnswer({ recorder: new Recorder(performance.now()) }); }}>
          Record my session
        </Button>
        <Button onClick={() => { setAnswer({ recorder: null }); }}>Play without recording</Button>
      </section>
    </main>
  );
}

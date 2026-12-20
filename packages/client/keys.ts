import { useEffect, useRef } from 'react';

interface Actions {
  readonly pause: () => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
}

/**
 * GDD section 06: Space pauses, Enter confirms and Escape cancels, wherever the focus is. Enter still presses a focused
 * button, and Space never does.
 */
export function useKeys(actions: Actions): void {
  const latest = useRef(actions);
  useEffect(() => { latest.current = actions; });
  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) latest.current.pause();
      } else if (event.key === 'Escape') latest.current.cancel();
      else if (event.key === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) latest.current.confirm();
    }, { signal });
    // Firefox presses a focused button when Space comes up, not when it goes down.
    document.addEventListener('keyup', (event) => { if (event.key === ' ') event.preventDefault(); }, { signal });
    return () => { stop.abort(); };
  }, []);
}

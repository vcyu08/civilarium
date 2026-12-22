import { useEffect, useRef } from 'react';

interface Actions {
  readonly pause: () => void;
  readonly confirm: () => void;
  readonly cancel: () => void;
}

/** A field that takes typed text: Space and Enter belong to it there (Phase 6: the bookmark's name). */
const typing = (target: EventTarget | null): boolean =>
  (target instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'file', 'submit', 'reset'].includes(target.type))
  || target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable);
/** Phase 7: a checkbox has no key but Space, and a radio button takes it too; there Space is theirs, not the clock's. */
const toggling = (target: EventTarget | null): boolean =>
  target instanceof HTMLInputElement && (target.type === 'checkbox' || target.type === 'radio');

/**
 * GDD section 06: Space pauses, Enter confirms and Escape cancels, wherever the focus is, except in a text field, and
 * Space ticks a focused checkbox or radio button.
 * Enter still presses a focused button, and Space never does.
 */
export function useKeys(actions: Actions): void {
  const latest = useRef(actions);
  useEffect(() => { latest.current = actions; });
  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    document.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (typing(event.target) && (event.key === ' ' || event.key === 'Enter')) return;
      if (toggling(event.target) && event.key === ' ') return;
      if (event.key === ' ') {
        event.preventDefault();
        if (!event.repeat) latest.current.pause();
      } else if (event.key === 'Escape') latest.current.cancel();
      else if (event.key === 'Enter' && !event.repeat && !(event.target instanceof HTMLButtonElement)) latest.current.confirm();
    }, { signal });
    // Firefox presses a focused button when Space comes up, not when it goes down.
    document.addEventListener('keyup', (event) => { if (event.key === ' ' && !typing(event.target) && !toggling(event.target)) event.preventDefault(); }, { signal });
    return () => { stop.abort(); };
  }, []);
}

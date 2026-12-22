import { useEffect, useRef } from 'react';
import { actionOf } from './key-map.ts';
import type { KeyMap } from './key-map.ts';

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

/** A key a focused slider answers itself, as the browser does: whatever the game would do with it waits. */
const ownKey = (target: EventTarget | null, key: string): boolean =>
  target instanceof HTMLInputElement && target.type === 'range' && /^(Arrow|Page|Home$|End$)/.test(key);

/**
 * GDD section 06: by default Space pauses, Enter confirms and Escape cancels, wherever the focus is. Phase 9 Task 5:
 * whatever keys the player chose instead. In a text field only cancelling works, and a focused checkbox or radio
 * button keeps Space. A focused button keeps Enter, and the pause key never presses it.
 */
export function useKeys(actions: Actions, keys: KeyMap): void {
  const latest = useRef({ actions, keys });
  useEffect(() => { latest.current = { actions, keys }; });
  useEffect(() => {
    const stop = new AbortController();
    const { signal } = stop;
    document.addEventListener('keydown', (event) => {
      const action = actionOf(latest.current.keys, event);
      if (action === null || ownKey(event.target, event.key)) return;
      if (typing(event.target) && action !== 'cancel') return;
      if (toggling(event.target) && event.key === ' ') return;
      const { actions: now } = latest.current;
      if (action === 'pause') {
        event.preventDefault();
        if (!event.repeat) now.pause();
      } else if (action === 'cancel') now.cancel();
      else if (action === 'confirm' && !event.repeat && !(event.key === 'Enter' && event.target instanceof HTMLButtonElement)) now.confirm();
    }, { signal });
    // Firefox presses a focused button when Space comes up, not when it goes down: not while Space is the pause key.
    document.addEventListener('keyup', (event) => {
      if (event.key === ' ' && latest.current.keys.pause === ' ' && !typing(event.target) && !toggling(event.target)) event.preventDefault();
    }, { signal });
    return () => { stop.abort(); };
  }, []);
}

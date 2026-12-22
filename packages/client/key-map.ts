// Phase 9 Task 5 (decision 4): the game's keyboard actions and the keys that do them, any of which the player may
// change. Tab and the keys a focused control answers itself (Enter and Space on a button) stay with the browser.

export const KEY_ACTIONS = ['pause', 'confirm', 'cancel', 'cellNext', 'cellPrevious', 'cellPageDown', 'cellPageUp', 'cellFirst', 'cellLast'] as const;
export type KeyAction = (typeof KEY_ACTIONS)[number];
/** Each action's key, as KeyboardEvent.key gives it, with letters in lower case. */
export type KeyMap = Readonly<Record<KeyAction, string>>;

/** GDD section 06: Space pauses, Enter confirms, Escape cancels; the arrows, pages, Home and End move in the list of cells. */
export const DEFAULT_KEYS: KeyMap = {
  pause: ' ', confirm: 'Enter', cancel: 'Escape',
  cellNext: 'ArrowDown', cellPrevious: 'ArrowUp', cellPageDown: 'PageDown', cellPageUp: 'PageUp', cellFirst: 'Home', cellLast: 'End',
};

/** What each action does, as a heading in the settings. */
export const actionNames: Readonly<Record<KeyAction, string>> = {
  pause: 'Pause and play', confirm: 'Confirm', cancel: 'Cancel and close',
  cellNext: 'Next cell in the list', cellPrevious: 'Previous cell in the list', cellPageDown: 'Six cells on', cellPageUp: 'Six cells back',
  cellFirst: 'First cell in the list', cellLast: 'Last cell in the list',
};
/** The same, as a verb phrase, for saying which action holds a key. */
const actionDoes: Readonly<Record<KeyAction, string>> = {
  pause: 'pauses and plays', confirm: 'confirms', cancel: 'cancels and closes',
  cellNext: 'moves to the next cell in the list', cellPrevious: 'moves to the previous cell in the list',
  cellPageDown: 'moves six cells on', cellPageUp: 'moves six cells back', cellFirst: 'moves to the first cell in the list', cellLast: 'moves to the last cell in the list',
};

const named: Readonly<Record<string, string>> = {
  ' ': 'Space', ArrowDown: 'Down arrow', ArrowUp: 'Up arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', PageDown: 'Page Down', PageUp: 'Page Up',
  CapsLock: 'Caps Lock', Control: 'Ctrl', Meta: 'Command',
};
export const keyName = (key: string): string => named[key] ?? (key.length === 1 ? key.toUpperCase() : key);

const normal = (key: string): string => (key.length === 1 ? key.toLowerCase() : key);
const ALONE = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph', 'Fn', 'NumLock', 'ScrollLock']);

interface Pressed { readonly key: string; readonly ctrlKey: boolean; readonly metaKey: boolean; readonly altKey: boolean }

/** The action a key press asks for, or null. Presses with Ctrl, Alt or Command are the browser's. */
export function actionOf(keys: KeyMap, event: Pressed): KeyAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = normal(event.key);
  return KEY_ACTIONS.find((action) => keys[action] === key) ?? null;
}

export type Rebinding = { readonly ok: true; readonly keys: KeyMap } | { readonly ok: false; readonly reason: string };

/** Gives `action` the key pressed, or says why it cannot have it. */
export function rebind(keys: KeyMap, action: KeyAction, event: Pressed): Rebinding {
  const refuse = (reason: string): Rebinding => ({ ok: false, reason });
  if (event.ctrlKey || event.metaKey || event.altKey) return refuse('Keys held with Ctrl, Alt or Command stay with the browser.');
  if (event.key === 'Tab') return refuse('Tab moves between controls, so it cannot be taken.');
  if (ALONE.has(event.key)) return refuse(`${keyName(event.key)} on its own cannot be a key here.`);
  if (event.key === 'Dead' || event.key === 'Unidentified' || event.key === 'Process' || event.key === '') return refuse('That key cannot be told apart here. Choose another.');
  const key = normal(event.key);
  const holder = KEY_ACTIONS.find((other) => other !== action && keys[other] === key);
  if (holder) return refuse(`${keyName(key)} already ${actionDoes[holder]}. Give that another key first.`);
  return { ok: true, keys: { ...keys, [action]: key } };
}

/** A stored key map, whole, with each key once; anything else is not one. */
export function isKeyMap(value: unknown): value is KeyMap {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const fields = value as Record<string, unknown>;
  if (Object.keys(fields).length !== KEY_ACTIONS.length) return false;
  const keys = KEY_ACTIONS.map((action) => fields[action]);
  return keys.every((key) => typeof key === 'string' && key !== '' && key !== 'Tab' && normal(key) === key && !ALONE.has(key))
    && new Set(keys).size === keys.length;
}

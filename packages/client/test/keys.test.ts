import { expect, test } from 'vitest';
import { actionOf, DEFAULT_KEYS, KEY_ACTIONS, keyName, rebind } from '../key-map.ts';
import { DEFAULT_SETTINGS, motionReduced, parseSettings, settingsText } from '../settings.ts';

// Phase 9 Task 5 (decision 4): every keyboard action can be remapped; a key another action holds, or one the browser
// needs, is refused with a reason.

const press = (key: string, held: { ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean } = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, ...held });

test('the default keys are those the game has always used', () => {
  expect(DEFAULT_KEYS).toEqual({
    pause: ' ', confirm: 'Enter', cancel: 'Escape',
    cellNext: 'ArrowDown', cellPrevious: 'ArrowUp', cellPageDown: 'PageDown', cellPageUp: 'PageUp', cellFirst: 'Home', cellLast: 'End',
  });
  expect(KEY_ACTIONS).toHaveLength(9);
  expect(actionOf(DEFAULT_KEYS, press(' '))).toBe('pause');
  expect(actionOf(DEFAULT_KEYS, press('Escape'))).toBe('cancel');
  expect(actionOf(DEFAULT_KEYS, press('x'))).toBeNull();
  // Keys held with Ctrl, Alt or Command are the browser's.
  expect(actionOf(DEFAULT_KEYS, press(' ', { ctrlKey: true }))).toBeNull();
});

test('a free key takes the action; a letter is the same with or without Shift', () => {
  const result = rebind(DEFAULT_KEYS, 'pause', press('P'));
  expect(result).toEqual({ ok: true, keys: { ...DEFAULT_KEYS, pause: 'p' } });
  if (!result.ok) return;
  expect(actionOf(result.keys, press('p'))).toBe('pause');
  expect(actionOf(result.keys, press('P'))).toBe('pause');
  expect(actionOf(result.keys, press(' '))).toBeNull();
  // Giving an action the key it already has changes nothing.
  expect(rebind(result.keys, 'pause', press('p'))).toEqual({ ok: true, keys: result.keys });
});

test('a key another action holds is refused with which, and keys the browser needs are refused with why', () => {
  expect(rebind(DEFAULT_KEYS, 'confirm', press(' '))).toEqual({ ok: false, reason: 'Space already pauses and plays. Give that another key first.' });
  expect(rebind(DEFAULT_KEYS, 'pause', press('ArrowDown'))).toEqual({ ok: false, reason: 'Down arrow already moves to the next cell in the list. Give that another key first.' });
  expect(rebind(DEFAULT_KEYS, 'pause', press('Tab'))).toEqual({ ok: false, reason: 'Tab moves between controls, so it cannot be taken.' });
  for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']) {
    expect(rebind(DEFAULT_KEYS, 'pause', press(key))).toEqual({ ok: false, reason: `${keyName(key)} on its own cannot be a key here.` });
  }
  expect(rebind(DEFAULT_KEYS, 'pause', press('p', { metaKey: true }))).toEqual({ ok: false, reason: 'Keys held with Ctrl, Alt or Command stay with the browser.' });
  expect(rebind(DEFAULT_KEYS, 'pause', press('Dead'))).toEqual({ ok: false, reason: 'That key cannot be told apart here. Choose another.' });
});

test('keys are named as on the keyboard', () => {
  expect([' ', 'Enter', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'PageDown', 'Home', 'p', '/'].map(keyName))
    .toEqual(['Space', 'Enter', 'Escape', 'Down arrow', 'Up arrow', 'Left arrow', 'Page Down', 'Home', 'P', '/']);
});

test('settings keep keys, contrast and motion; older settings get the defaults for them, and damaged keys go back to the defaults', () => {
  const mine = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_KEYS, pause: 'p' }, contrast: 'high', motion: 'reduce' } as const;
  expect(parseSettings(settingsText(mine))).toEqual(mine);
  expect(parseSettings('{"version":1,"sound":{"muted":true,"music":5,"ambience":5}}')).toEqual({ ...DEFAULT_SETTINGS, sound: { muted: true, music: 5, ambience: 5 } });
  const twice = JSON.stringify({ ...mine, keys: { ...DEFAULT_KEYS, confirm: ' ' } });
  expect(parseSettings(twice).keys).toEqual(DEFAULT_KEYS);
  expect(parseSettings(JSON.stringify({ ...mine, contrast: 'loud' })).contrast).toBe('standard');
  expect(DEFAULT_SETTINGS).toMatchObject({ keys: DEFAULT_KEYS, contrast: 'standard', motion: 'system' });
});

test('reduced motion follows the system unless the player chose', () => {
  expect([motionReduced('system', true), motionReduced('system', false)]).toEqual([true, false]);
  expect([motionReduced('reduce', false), motionReduced('full', true)]).toEqual([true, false]);
});

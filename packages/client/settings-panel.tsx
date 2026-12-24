import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from './button.tsx';
import { actionNames, DEFAULT_KEYS, KEY_ACTIONS, keyName, rebind } from './key-map.ts';
import type { KeyAction } from './key-map.ts';
import type { Contrast, Motion, Settings, SoundSettings } from './settings.ts';

// Phase 9 Tasks 4 and 5 (decisions 3 and 4): the keys, the look and the sound, kept on this device.

interface Props {
  readonly settings: Settings;
  readonly onChange: (settings: Settings) => void;
  /** Whether sound has started: browsers allow it only after the first press of Play. */
  readonly started: boolean;
  /** Whether the system asks for reduced motion, to say what "follow the system" means now. */
  readonly systemReduces: boolean;
}

const motions: readonly { readonly value: Motion; readonly label: string }[] = [
  { value: 'system', label: 'Follow the system' }, { value: 'reduce', label: 'Reduce motion' }, { value: 'full', label: 'Full motion' },
];

export function SettingsPanel({ settings, onChange, started, systemReduces }: Props) {
  const { sound, keys } = settings;
  /** The action waiting for a key, and why the last key was refused. */
  const [waiting, setWaiting] = useState<KeyAction | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const change = (next: Partial<SoundSettings>): void => { onChange({ ...settings, sound: { ...sound, ...next } }); };
  const take = (action: KeyAction, event: KeyboardEvent): void => {
    // Tab still moves on, which leaves the key as it was.
    if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    const result = rebind(keys, action, event);
    if (!result.ok) { setRefused(result.reason); return; }
    setRefused(null);
    setWaiting(null);
    onChange({ ...settings, keys: result.keys });
  };
  const slider = (name: 'music' | 'ambience', label: string) => (
    <label>
      <span>{label}</span>
      <input
        type="range" min={0} max={100} step={5} value={sound[name]} aria-valuetext={`${sound[name]} percent`}
        onChange={(event) => { change({ [name]: Number(event.currentTarget.value) }); }}
      />
      <output>{sound[name]}%</output>
    </label>
  );
  return (
    <>
      <h2>Settings</h2>
      <fieldset className="settings keys">
        <legend>Keys</legend>
        <p>Choose Change, then press the new key. Tab moves on without changing it.</p>
        <ul aria-label="Keys">
          {KEY_ACTIONS.map((action) => (
            <li key={action}>
              <span>{actionNames[action]}: <b>{keyName(keys[action])}</b></span>
              <Button
                aria-label={waiting === action ? `Press a key for ${actionNames[action]}` : `Change the key for ${actionNames[action]}`}
                aria-pressed={waiting === action}
                onClick={() => { setRefused(null); setWaiting(waiting === action ? null : action); }}
                onKeyDown={(event) => { if (waiting === action) take(action, event); }}
                onBlur={() => { if (waiting === action) setWaiting(null); }}
              >
                {waiting === action ? 'Press a key…' : 'Change'}
              </Button>
            </li>
          ))}
        </ul>
        {refused !== null && <p className="refusal" role="alert">{refused}</p>}
        <div className="actions">
          <Button onClick={() => { setWaiting(null); setRefused(null); onChange({ ...settings, keys: DEFAULT_KEYS }); }}>Put back the usual keys</Button>
        </div>
      </fieldset>
      <fieldset className="settings">
        <legend>Display</legend>
        <label>
          <input
            type="checkbox" checked={settings.contrast === 'high'}
            onChange={(event) => { onChange({ ...settings, contrast: (event.currentTarget.checked ? 'high' : 'standard') satisfies Contrast }); }}
          />
          <span>High contrast</span>
        </label>
        <label>
          <input type="checkbox" checked={!settings.guidance} onChange={(event) => { onChange({ ...settings, guidance: !event.currentTarget.checked }); }} />
          <span>Hide guidance</span>
        </label>
        <div role="radiogroup" aria-label="Motion" className="choices">
          {motions.map((m) => (
            <label key={m.value}>
              <input type="radio" name="motion" value={m.value} checked={settings.motion === m.value} onChange={() => { onChange({ ...settings, motion: m.value }); }} />
              <span>{m.value === 'system' ? `${m.label} (now: ${systemReduces ? 'reduced' : 'full'})` : m.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="settings">
        <legend>Sound</legend>
        <label>
          <input type="checkbox" checked={sound.muted} onChange={(event) => { change({ muted: event.currentTarget.checked }); }} />
          <span>Mute all sound</span>
        </label>
        {slider('music', 'Music')}
        {slider('ambience', 'Ambience: wind, water and work')}
        <p>{started ? 'Sound is playing.' : 'Sound starts when you first press Play.'} Warning bells always show a caption as well.</p>
      </fieldset>
    </>
  );
}

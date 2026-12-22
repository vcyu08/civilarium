import type { Settings, SoundSettings } from './settings.ts';

// Phase 9 Task 4 (decision 3): the sound sliders and the master mute. Phase 9 Task 5 adds the rest of the settings.

interface Props {
  readonly settings: Settings;
  readonly onChange: (settings: Settings) => void;
  /** Whether sound has started: browsers allow it only after the first press of Play. */
  readonly started: boolean;
}

export function SettingsPanel({ settings, onChange, started }: Props) {
  const { sound } = settings;
  const change = (next: Partial<SoundSettings>): void => { onChange({ ...settings, sound: { ...sound, ...next } }); };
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

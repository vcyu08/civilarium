// Phase 9 Tasks 4 and 5: the player's settings, kept on this device. They are not part of any game or save.

export interface SoundSettings {
  /** The master mute: nothing plays, bells included. Captions still show. */
  readonly muted: boolean;
  /** Each slider from 0 to 100. */
  readonly music: number;
  readonly ambience: number;
}

export interface Settings {
  readonly version: 1;
  readonly sound: SoundSettings;
}

export const SETTINGS_KEY = 'civilarium-settings';

export const DEFAULT_SETTINGS: Settings = { version: 1, sound: { muted: false, music: 30, ambience: 60 } };

export const settingsText = (settings: Settings): string => JSON.stringify(settings);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isLevel = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100;

/** The settings as written, or the defaults when there are none or they are damaged: settings are easily set again. */
export function parseSettings(text: string | null): Settings {
  if (text === null) return DEFAULT_SETTINGS;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return DEFAULT_SETTINGS; }
  if (!isRecord(value) || value['version'] !== 1 || !isRecord(value['sound'])) return DEFAULT_SETTINGS;
  const { muted, music, ambience } = value['sound'];
  if (typeof muted !== 'boolean' || !isLevel(music) || !isLevel(ambience)) return DEFAULT_SETTINGS;
  return { version: 1, sound: { muted, music, ambience } };
}

/** Where settings are kept: localStorage in the browser. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const loadSettings = (storage: SettingsStorage): Settings => parseSettings(storage.getItem(SETTINGS_KEY));
export const saveSettings = (storage: SettingsStorage, settings: Settings): void => { storage.setItem(SETTINGS_KEY, settingsText(settings)); };

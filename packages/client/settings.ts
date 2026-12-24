import { DEFAULT_KEYS, isKeyMap } from './key-map.ts';
import type { KeyMap } from './key-map.ts';

// Phase 9 Tasks 4 and 5: the player's settings, kept on this device. They are not part of any game or save.

export interface SoundSettings {
  /** The master mute: nothing plays, bells included. Captions still show. */
  readonly muted: boolean;
  /** Each slider from 0 to 100. */
  readonly music: number;
  readonly ambience: number;
}

/** Task 5: high contrast takes every text and control outline to 7:1. */
export type Contrast = 'standard' | 'high';
/** Task 5: reduced motion follows the system unless the player chooses. */
export type Motion = 'system' | 'reduce' | 'full';

export interface Settings {
  readonly version: 1;
  readonly sound: SoundSettings;
  readonly keys: KeyMap;
  readonly contrast: Contrast;
  readonly motion: Motion;
  /** Civilarium 1.1 Task 5: the guided opening's prompts; "Hide guidance" turns them off. */
  readonly guidance: boolean;
}

export const motionReduced = (motion: Motion, systemReduces: boolean): boolean => (motion === 'system' ? systemReduces : motion === 'reduce');

export const SETTINGS_KEY = 'civilarium-settings';

export const DEFAULT_SETTINGS: Settings = {
  version: 1, sound: { muted: false, music: 30, ambience: 60 }, keys: DEFAULT_KEYS, contrast: 'standard', motion: 'system', guidance: true,
};

export const settingsText = (settings: Settings): string => JSON.stringify(settings);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isLevel = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 100;

/**
 * The settings as written, or the defaults when there are none or they are damaged: settings are easily set again.
 * Each part is checked on its own, so settings written before a part existed keep the rest.
 */
export function parseSettings(text: string | null): Settings {
  if (text === null) return DEFAULT_SETTINGS;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return DEFAULT_SETTINGS; }
  if (!isRecord(value) || value['version'] !== 1 || !isRecord(value['sound'])) return DEFAULT_SETTINGS;
  const { muted, music, ambience } = value['sound'];
  if (typeof muted !== 'boolean' || !isLevel(music) || !isLevel(ambience)) return DEFAULT_SETTINGS;
  const { keys, contrast, motion, guidance } = value;
  return {
    version: 1, sound: { muted, music, ambience },
    keys: isKeyMap(keys) ? keys : DEFAULT_KEYS,
    contrast: contrast === 'high' ? 'high' : 'standard',
    motion: motion === 'reduce' || motion === 'full' ? motion : 'system',
    guidance: guidance !== false,
  };
}

/** Where settings are kept: localStorage in the browser. */
export interface SettingsStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
export const loadSettings = (storage: SettingsStorage): Settings => parseSettings(storage.getItem(SETTINGS_KEY));
export const saveSettings = (storage: SettingsStorage, settings: Settings): void => { storage.setItem(SETTINGS_KEY, settingsText(settings)); };

/** Task 5: the look the page is drawn in. On the root, so the new-game screen follows it too. */
export function applyContrast(contrast: Contrast): void {
  document.documentElement.classList.toggle('contrast-high', contrast === 'high');
}

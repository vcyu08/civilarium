import { dayOfTick, VICTORIES } from '@civilarium/contracts';
import type { Founding, Victory, WorldView } from '@civilarium/contracts';
import { foundingOf, population } from '@civilarium/runtime/messages';
import { victoryNames } from './victories.ts';

// Phase 9 Task 2 (decision 1): a campaign is a chain of settlements on one island. Each settlement is an ordinary game
// with saves of its own, in a database of its own; this record only links them, and is kept on this device.

export type Ending =
  | { readonly how: 'died-out'; readonly day: number }
  | { readonly how: 'won'; readonly victory: Victory; readonly day: number };

export interface Settlement {
  /** 1 for the first settlement, and one more for each after it. */
  readonly number: number;
  /** Where its saves are kept. */
  readonly database: string;
  /** Null while it is being played: only the last settlement is. */
  readonly ended: Ending | null;
  /**
   * Phase 9 Task 3: what every settlement after the first lands with, taken from the one before as it ended. Kept here
   * so that the settlement starts with it however long after founding it is first opened.
   */
  readonly founding?: Founding;
}

export interface CampaignRecord {
  readonly version: 1;
  readonly settlements: readonly Settlement[];
}

/** The first settlement keeps the database the campaign used before it had a record (Phase 9 Task 1). */
export const CAMPAIGN_DATABASE = 'civilarium-campaign';
export const CAMPAIGN_RECORD_KEY = 'civilarium-campaign-record';
const databaseOf = (number: number): string => (number === 1 ? CAMPAIGN_DATABASE : `${CAMPAIGN_DATABASE}-${number}`);

export const newCampaign = (): CampaignRecord => ({ version: 1, settlements: [{ number: 1, database: databaseOf(1), ended: null }] });

/** The settlement being played. */
export const currentSettlement = (record: CampaignRecord): Settlement => {
  const last = record.settlements.at(-1);
  if (!last) throw new Error('a campaign has at least one settlement');
  return last;
};

/** How the settlement has ended, if it has: no one is left alive, or a victory was won (GDD section 05). */
export function endingOf(world: WorldView): Ending | null {
  if (population(world) === 0) return { how: 'died-out', day: dayOfTick(world.tick) };
  const { won } = world.victory;
  return won ? { how: 'won', victory: won.victory, day: won.day } : null;
}

/**
 * Closes the settlement being played with its ending, and opens the next in a database of its own, to land among
 * what the one before left (Phase 9 Task 3).
 */
export function foundNext(record: CampaignRecord, world: WorldView): CampaignRecord {
  const ending = endingOf(world);
  if (!ending) throw new Error('a settlement still going cannot be followed');
  const last = currentSettlement(record);
  const number = last.number + 1;
  const founding = foundingOf(world, number);
  return {
    version: 1,
    settlements: [...record.settlements.slice(0, -1), { ...last, ended: ending }, { number, database: databaseOf(number), ended: null, founding }],
  };
}

export const recordText = (record: CampaignRecord): string => JSON.stringify(record);

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const isDay = (value: unknown): value is number => Number.isInteger(value) && Number(value) >= 1;

function isEnding(value: unknown): value is Ending {
  if (!isRecord(value) || !isDay(value['day'])) return false;
  if (value['how'] === 'died-out') return Object.keys(value).length === 2;
  return value['how'] === 'won' && (VICTORIES as readonly unknown[]).includes(value['victory']) && Object.keys(value).length === 3;
}

/**
 * The record as written, or a new campaign when nothing was. Null when it is damaged: settlements numbered out of
 * order, in the wrong databases, or ended but for the last.
 */
export function parseRecord(text: string | null): CampaignRecord | null {
  if (text === null) return newCampaign();
  let value: unknown;
  try { value = JSON.parse(text); } catch { return null; }
  if (!isRecord(value) || value['version'] !== 1 || !Array.isArray(value['settlements']) || value['settlements'].length === 0) return null;
  const settlements: unknown[] = value['settlements'];
  // The founding's shape is checked again where the settlement starts, at the worker boundary.
  const fine = settlements.every((s, i) => isRecord(s) && s['number'] === i + 1 && s['database'] === databaseOf(i + 1)
    && (i === settlements.length - 1 ? s['ended'] === null : isEnding(s['ended']))
    && (i === 0 ? s['founding'] === undefined : isRecord(s['founding']) && s['founding']['settlement'] === i + 1));
  return fine ? (value as unknown as CampaignRecord) : null;
}

/** Where the record is kept: localStorage in the browser. */
export interface RecordStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Null when the record is damaged, so it is never written over. */
export const loadCampaign = (storage: RecordStorage, key: string): CampaignRecord | null => parseRecord(storage.getItem(key));
export const saveCampaign = (storage: RecordStorage, key: string, record: CampaignRecord): void => { storage.setItem(key, recordText(record)); };

export function endingText(ending: Ending): string {
  return ending.how === 'died-out' ? `died out on day ${ending.day}` : `won ${victoryNames[ending.victory]} on day ${ending.day}`;
}

export const settlementText = (settlement: Settlement): string =>
  `Settlement ${settlement.number}: ${settlement.ended ? endingText(settlement.ended) : 'being played now'}.`;

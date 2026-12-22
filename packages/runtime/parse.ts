import { RESEARCH_IDS } from '@civilarium/contracts';
import type { Command } from '@civilarium/contracts';
import { facilities } from '@civilarium/sim-core';
import { speeds } from './pacer.ts';
import type { Request } from './protocol.ts';

type Fields = Readonly<Record<string, unknown>>;
type Check = (value: unknown) => boolean;

const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value);
const text: Check = (value) => typeof value === 'string';
const count: Check = (value) => Number.isSafeInteger(value) && Number(value) >= 0;
const entityId: Check = (value) => Number.isSafeInteger(value) && Number(value) >= 1;
const isPlace: Check = (value) => isFields(value) && typeof value['branchId'] === 'string' && count(value['slot']);
const entityPair: Check = (value) => Array.isArray(value) && value.length === 2 && value.every(entityId);

const commandFields: Readonly<Record<Command['type'], Readonly<Record<string, Check>>>> = {
  // The rules refuse an unknown recipe or tile with a reason; here they only need the right shape.
  PlaceBuilding: { tileId: entityId, tileRevision: count, recipe: text },
  PlacePath: { edge: entityPair, edgeRevision: count },
  CancelProject: { queueId: entityId, targetRevision: count },
  MoveProject: { queueId: entityId, targetRevision: count, before: (value) => value === null || entityId(value) },
  SetPlaces: { buildingId: entityId, tileRevision: count, places: count },
  SetResearch: { project: (value) => value === null || typeof value === 'string' },
  SetPolicy: { policy: (value) => typeof value === 'string' && ['foodReserve', 'ration', 'forestFloor', 'immigration', 'tuitionGrant', 'marketFee', 'incomeTax', 'extractionPermits'].includes(value), value: count },
  SellGoods: { sellerId: entityId, buyerId: entityId, commodity: (value) => value === 'food' || value === 'water', quantity: count, price: count },
  AnswerEvent: { proposalId: entityId, accept: (value) => typeof value === 'boolean' },
  Demolish: { buildingId: entityId, tileRevision: count },
  SetWaterChoice: { choice: (value) => value === 'conserve' || value === 'extract' },
  ZoneCell: { tileId: entityId, tileRevision: count, zoned: (value) => typeof value === 'boolean' },
  AnswerDevelopment: { proposalId: entityId, accept: (value) => typeof value === 'boolean' },
};

function has(fields: Fields, checks: Readonly<Record<string, Check>>, what: string): void {
  for (const [name, check] of Object.entries(checks)) {
    if (!check(fields[name])) throw new TypeError(`${what} has a bad ${name}`);
  }
}

const isCommand: Check = (value) => {
  if (!isFields(value) || typeof value['type'] !== 'string' || !Object.hasOwn(commandFields, value['type'])) return false;
  has(value, { seq: entityId, tick: count, ...commandFields[value['type'] as Command['type']] }, value['type']);
  return true;
};

/** Checks one entry of a stored command log. */
export const isLoggedCommand = (entry: unknown): boolean => {
  try {
    return isFields(entry) && count(entry['tick']) && isCommand(entry['command']);
  } catch {
    return false;
  }
};

const exactly = (value: unknown, names: readonly string[]): value is Fields =>
  isFields(value) && Object.keys(value).length === names.length && names.every((name) => Object.hasOwn(value, name));
const isRuin: Check = (value) => exactly(value, ['type', 'tileId']) && typeof value['type'] === 'string'
  && Object.hasOwn(facilities, value['type']) && entityId(value['tileId']);
/** Phase 9 Task 3: a later settlement's founding. The rules decide what of it lands; here only its shape is checked. */
const isFounding: Check = (value) => exactly(value, ['settlement', 'ruins', 'discoveries'])
  && Number.isSafeInteger(value['settlement']) && Number(value['settlement']) >= 2
  && Array.isArray(value['ruins']) && value['ruins'].every(isRuin)
  && Array.isArray(value['discoveries']) && value['discoveries'].every((d) => (RESEARCH_IDS as readonly unknown[]).includes(d))
  && new Set(value['discoveries']).size === value['discoveries'].length;

const requestFields: Readonly<Record<Request['type'], Readonly<Record<string, Check>>>> = {
  Init: {
    seed: text, opening: (value) => value === undefined || value === 'greybox' || value === 'rival',
    founding: (value) => value === undefined || isFounding(value),
  },
  Queue: { command: isCommand },
  SetSpeed: { speed: (value) => speeds.some((speed) => speed === value) },
  Pause: {},
  Checkpoint: {},
  Restore: {
    tick: (value) => value === undefined || count(value), replay: (value) => typeof value === 'boolean',
    branchId: (value) => value === undefined || (typeof value === 'string' && value.length > 0), slot: (value) => value === undefined || count(value),
  },
  ListSaves: {},
  Compare: {
    jobId: entityId, a: (value) => isPlace(value), b: (value) => isPlace(value), day: (value) => value === undefined || entityId(value),
  },
  CancelJob: { jobId: entityId },
  Export: { branchId: (value) => value === undefined || (typeof value === 'string' && value.length > 0), slot: (value) => value === undefined || count(value) },
  Import: { text },
  ContinueUnderRules: { branchId: (value) => typeof value === 'string' && value.length > 0, slot: count },
  DeleteSave: { branchId: (value) => typeof value === 'string' && value.length > 0, slot: count },
  // A name a person can read and the list can show in one line.
  Bookmark: { name: (value) => typeof value === 'string' && value.trim().length > 0 && value.length <= 60 },
  RequestFullState: {},
};

/** Validates a packet at the worker boundary (TDD section 02). Throws when it is not a well-formed request. */
export function parseRequest(data: unknown): Request {
  if (!isFields(data) || typeof data['type'] !== 'string' || !Object.hasOwn(requestFields, data['type'])) {
    throw new TypeError('unknown request');
  }
  const type = data['type'] as Request['type'];
  has(data, { sessionId: text, revision: count, ...requestFields[type] }, type);
  // A campaign's settlements are island games; the rival game has none.
  if (type === 'Init' && data['founding'] !== undefined && data['opening'] !== undefined) throw new TypeError('Init has a founding and an opening');
  // Every field of this request type has just been checked.
  return data as unknown as Request;
}

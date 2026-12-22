import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { createVillage, foundingOf } from '@civilarium/sim-core';
import { CAMPAIGN_DATABASE, endingOf, foundNext, loadCampaign, newCampaign, parseRecord, recordText, saveCampaign, settlementText } from '../campaign.ts';

// Phase 9 Task 2 (decision 1): a campaign is a chain of settlements on one island. The record only links them; each
// settlement is an ordinary game in a database of its own.

const village = (): World => createVillage('aurel');
/** A settlement that has ended as told. */
const ended = (day: number, victory?: 'prosperity' | 'stewardship' | 'learning'): World => {
  const world = village();
  world.tick = tick((day - 1) * 4);
  if (victory) world.victory = { ...world.victory, won: { victory, day } };
  else world.citizens = world.citizens.map((c) => ({ ...c, status: 'dead' as const }));
  return world;
};

test('a new campaign has one settlement, being played, in the database the campaign has always used', () => {
  expect(newCampaign()).toEqual({ version: 1, settlements: [{ number: 1, database: CAMPAIGN_DATABASE, ended: null }] });
  expect(CAMPAIGN_DATABASE).toBe('civilarium-campaign');
});

test('a settlement ends when it wins a victory or when no one is left alive', () => {
  const world = village();
  expect(endingOf(world)).toBeNull();
  world.victory = { ...world.victory, won: { victory: 'stewardship', day: 900 } };
  expect(endingOf(world)).toEqual({ how: 'won', victory: 'stewardship', day: 900 });
  // Dying out after winning is the later fact, so it is the ending. Day 1201 starts at tick 1200 * 4.
  world.tick = tick(1200 * 4);
  world.citizens = world.citizens.map((c) => ({ ...c, status: 'dead' as const }));
  expect(endingOf(world)).toEqual({ how: 'died-out', day: 1201 });
});

test('founding the next settlement closes the last and opens a new database for the next, with what the last left', () => {
  const first = newCampaign();
  const world = ended(640);
  const second = foundNext(first, world);
  expect(second.settlements).toEqual([
    { number: 1, database: 'civilarium-campaign', ended: { how: 'died-out', day: 640 } },
    { number: 2, database: 'civilarium-campaign-2', ended: null, founding: foundingOf(world, 2) },
  ]);
  const third = foundNext(second, ended(1500, 'learning'));
  expect(third.settlements[1]?.ended).toEqual({ how: 'won', victory: 'learning', day: 1500 });
  expect(third.settlements[2]?.founding?.settlement).toBe(3);
  expect(third.settlements.map((s) => s.database)).toEqual(['civilarium-campaign', 'civilarium-campaign-2', 'civilarium-campaign-3']);
  // The record it was made from is unchanged, and a settlement still going cannot be followed.
  expect(first.settlements).toHaveLength(1);
  expect(() => foundNext(first, village())).toThrow();
});

test('a record survives being written and read; nothing written means a new campaign; a damaged one is refused', () => {
  const record = foundNext(newCampaign(), ended(720, 'prosperity'));
  expect(parseRecord(recordText(record))).toEqual(record);
  // A later settlement without its founding is damaged.
  const unfounded = JSON.parse(recordText(record)) as { settlements: { founding?: unknown }[] };
  delete unfounded.settlements[1]?.founding;
  expect(parseRecord(JSON.stringify(unfounded))).toBeNull();
  expect(parseRecord(null)).toEqual(newCampaign());
  for (const bad of ['not json', '{}', '{"version":1,"settlements":[]}', '{"version":2,"settlements":[{"number":1,"database":"x","ended":null}]}',
    '{"version":1,"settlements":[{"number":1,"database":"civilarium-campaign","ended":{"how":"won","day":3}}]}']) {
    expect(parseRecord(bad), bad).toBeNull();
  }
});

test('the record is kept under its key, and a damaged one is never written over', () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => { kept.set(key, value); } };
  expect(loadCampaign(storage, 'k')).toEqual(newCampaign());
  const record = foundNext(newCampaign(), ended(5));
  saveCampaign(storage, 'k', record);
  expect(loadCampaign(storage, 'k')).toEqual(record);
  kept.set('k', 'damaged');
  expect(loadCampaign(storage, 'k')).toBeNull();
});

test('each settlement is described in a line', () => {
  expect(settlementText({ number: 1, database: 'a', ended: { how: 'died-out', day: 640 } })).toBe('Settlement 1: died out on day 640.');
  expect(settlementText({ number: 2, database: 'b', ended: { how: 'won', victory: 'stewardship', day: 900 } })).toBe('Settlement 2: won Stewardship on day 900.');
  expect(settlementText({ number: 3, database: 'c', ended: null })).toBe('Settlement 3: being played now.');
});

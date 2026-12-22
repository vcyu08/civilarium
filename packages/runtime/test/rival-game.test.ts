import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { stockAccount } from '@civilarium/sim-core';
import { parseRequest } from '../parse.ts';
import { connect, worldOf } from './connect.ts';

// Phase 8 Task 1 (decision 1): a rival game starts from its own opening, through the same protocol, and replays.

test('Init with the rival opening starts a game with the village upriver, and the UI sees its aquifer draws', async () => {
  const { link, session, runToTick } = connect({ seed: null });
  link.init('aurel', 'rival');
  await session.settled();
  expect(worldOf(link).rival).toMatchObject({ waterRequest: 20_000 });
  link.setSpeed(20);
  runToTick(firstTickOfDay(gameDay(3)));
  await session.settled();
  expect(Object.keys(worldOf(link).accounts)).toContain(stockAccount('aquifer'));
});

test('a plain Init still starts the island game, with no rival', async () => {
  const { link, session } = connect();
  await session.settled();
  expect('rival' in worldOf(link)).toBe(false);
});

test('the rival opening parses; an unknown opening is refused', () => {
  expect(parseRequest({ type: 'Init', seed: 'aurel', opening: 'rival', sessionId: 's', revision: 0 })).toMatchObject({ opening: 'rival' });
  expect(() => parseRequest({ type: 'Init', seed: 'aurel', opening: 'pirates', sessionId: 's', revision: 0 })).toThrow(TypeError);
});

// Phase 8 Task 3 (decision 4): the clock holds itself once before each year closes, so the review can be answered.
test('play is held before the year closes; a choice made there is the one the review takes, and playing on runs it', { timeout: 120_000 }, async () => {
  const { link, session, seen, run } = connect({ seed: null });
  link.init('aurel', 'rival');
  await session.settled();
  link.setSpeed(20);
  for (let i = 0; i < 2_000 && !seen.some((r) => r.type === 'Held'); i += 1) run(1_000);
  await session.settled();
  const held = seen.find((r) => r.type === 'Held');
  expect(held).toMatchObject({ type: 'Held', reason: 'water-review', tick: 360 * 4 - 1 });
  // The clock stays stopped there.
  run(5_000);
  expect(session.world?.tick).toBe(360 * 4 - 1);
  link.queue({ type: 'SetWaterChoice', choice: 'extract' });
  await session.settled();
  link.setSpeed(20);
  run(2_000);
  await session.settled();
  expect(worldOf(link).rival?.reviews[0]).toMatchObject({ year: 1, mine: 'extract', theirs: 'conserve' });
  // Held once a year, not again on the same boundary.
  expect(seen.filter((r) => r.type === 'Held')).toHaveLength(1);
});

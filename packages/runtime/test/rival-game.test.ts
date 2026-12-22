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
  expect(worldOf(link).rival).toEqual({ waterRequest: 20_000 });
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

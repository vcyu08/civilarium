import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Founding } from '@civilarium/contracts';
import { campaignRulesHash, createVillage, foundingOf, stateHash } from '@civilarium/sim-core';
import { parseRequest } from '../parse.ts';
import { connect, worldOf } from './connect.ts';

// Phase 9 Task 3 (decision 1): a campaign's later settlement starts through the same protocol from its founding, is
// saved and restored like any game, and replays.

const plain = createVillage('aurel');
const free = plain.map.tiles.filter((t) => t.terrain === 'grass' && !plain.buildings.some((b) => b.tileId === t.id)).map((t) => t.id);
const [a, b] = free;
if (a === undefined || b === undefined) throw new Error('no free grass');
const founding: Founding = { settlement: 2, ruins: [{ type: 'house', tileId: a }, { type: 'quarry', tileId: b }], discoveries: ['writing', 'academy', 'archives'] };

test('Init with a founding starts the settlement among its ruins, and a restore brings back the same state', async () => {
  const game = connect({ seed: null });
  game.link.init('aurel', undefined, founding);
  await game.session.settled();
  const world = worldOf(game.link);
  expect(world.rulesHash).toBe(campaignRulesHash);
  expect(world.campaign?.ruins.map((r) => r.type)).toEqual(['house', 'quarry']);
  expect(world.discoveries.map((d) => d.project)).toEqual(['writing', 'academy', 'archives']);
  game.link.setSpeed(20);
  game.runToTick(firstTickOfDay(gameDay(40)));
  game.link.checkpoint();
  await game.session.settled();
  const hash = stateHash(worldOf(game.link));
  // The same founding, played the same, reaches the same state; and the save opens under the campaign's rules.
  const again = connect({ seed: null, shelf: game.shelf });
  again.link.restore({ replay: true });
  await again.session.settled();
  expect(stateHash(worldOf(again.link))).toBe(hash);
  expect(foundingOf(worldOf(again.link), 3).ruins).toEqual(founding.ruins);
});

test('a founding parses; a bad one, or one with the rival opening, is refused', () => {
  const init = (extra: object) => ({ type: 'Init', seed: 'aurel', sessionId: 's', revision: 0, ...extra });
  expect(parseRequest(init({ founding }))).toMatchObject({ founding });
  for (const bad of [
    { settlement: 1, ruins: [], discoveries: [] },
    { settlement: 2, ruins: [{ type: 'hall', tileId: 5 }], discoveries: [] },
    { settlement: 2, ruins: [{ type: 'house', tileId: 0 }], discoveries: [] },
    { settlement: 2, ruins: [{ type: 'house', tileId: 5, extra: 1 }], discoveries: [] },
    { settlement: 2, ruins: [], discoveries: ['alchemy'] },
    { settlement: 2, ruins: [], discoveries: ['writing', 'writing'] },
    { settlement: 2, ruins: [] },
  ]) expect(() => parseRequest(init({ founding: bad })), JSON.stringify(bad)).toThrow(TypeError);
  expect(() => parseRequest(init({ founding, opening: 'rival' }))).toThrow(TypeError);
});

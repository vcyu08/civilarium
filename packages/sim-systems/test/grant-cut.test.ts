import { coins, DAYS_PER_MONTH, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { createVillage, knownFromStart, openTreasury, post, TREASURY } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { citizenRules } from '../rules.ts';

// Phase 4 Task 4, decision 1: a commitment that cannot be met at payment is cut and logged.

test('a grant the treasury cannot pay at month close is recorded as a cut, naming the student and the shortfall', () => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  openTreasury(world);
  const ids = world.citizens.slice(0, 2).map((c) => c.id);
  world.citizens = world.citizens.map((c) => (ids.includes(c.id) ? { ...c, workplaceId: null, study: { schoolId: 1 as never, trade: 'farming', days: 0 } } : c));
  world.policy = { ...world.policy, tuitionGrant: 5 };
  post(world, { causeId: 'test', transfers: [{ source: TREASURY, destination: 'external:test', commodity: 'coins', quantity: coins(197) }] });
  world.tick = tick(firstTickOfDay(gameDay(DAYS_PER_MONTH)) + 3);
  citizenRules.monthClose?.(world);
  const cuts = world.events.filter((e) => e.kind === 'grant-cut');
  expect(cuts.length).toBe(1);
  expect(cuts[0]?.measurements).toMatchObject({ owed: coins(5) });
});

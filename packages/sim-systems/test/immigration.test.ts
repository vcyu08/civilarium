import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { Command } from '@civilarium/contracts';
import { applyCommand, createVillage, runUntil } from '@civilarium/sim-core';
import { expect, test } from 'vitest';
import { citizenRules } from '../rules.ts';

// Phase 4 Task 3: closed immigration stops arrivals from the next month close (GDD section 04).

test('Aurel takes a household at the first month close when open, and none when closed the day before', () => {
  const open = createVillage('aurel');
  runUntil(open, [], firstTickOfDay(gameDay(31)), citizenRules);
  expect(open.events.filter((e) => e.kind === 'arrival').length).toBeGreaterThan(0);
  const closed = createVillage('aurel');
  runUntil(closed, [], firstTickOfDay(gameDay(29)), citizenRules);
  const close: Command = { type: 'SetPolicy', seq: closed.lastSequence + 1, tick: closed.tick, policy: 'immigration', value: 0 };
  expect(applyCommand(closed, close, citizenRules)).toEqual({ ok: true });
  runUntil(closed, [], firstTickOfDay(gameDay(91)), citizenRules);
  expect(closed.events.filter((e) => e.kind === 'arrival')).toEqual([]);
});

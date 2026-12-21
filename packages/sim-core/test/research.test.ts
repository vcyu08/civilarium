import { expect, test } from 'vitest';
import { dayOfTick, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { Command, LoggedCommand, ResearchId, World } from '@civilarium/contracts';
import { RESEARCH } from '@civilarium/content';
import { applyCommand, auditLedger, createVillage, eraOpen, KNOWLEDGE_POOL, pointsOf, runUntil, villageRules } from '../index.ts';

// Phase 3 Task 3: knowledge and research (GDD section 04).

let seq = 0;
const choose = (at: number, project: ResearchId | null): LoggedCommand<Command> => {
  seq += 1;
  return { tick: tick(at), command: { type: 'SetResearch', seq, tick: tick(at), project } };
};
const discoveredOn = (world: World, project: ResearchId) => {
  const found = world.discoveries.find((d) => d.project === project);
  return found ? dayOfTick(found.tick) : null;
};
/** The knowledge that has ever reached the pool, per day, read from the ledger. */
const dailyKnowledge = (world: World): number => {
  const made = world.ledger.filter((e) => e.destination === KNOWLEDGE_POOL && e.source.startsWith('external:'));
  const days = new Set(made.map((e) => dayOfTick(e.tick))).size;
  return made.reduce((sum, e) => sum + e.quantity, 0) / days;
};

test('the hall makes 0.25 a day; Tools then Writing complete on the days the knowledge ledger predicts', () => {
  seq = 0;
  const world = createVillage('aurel');
  // Tools from day 1: 12 / 0.25 = 48 day closes. Writing from day 49: 25 / 0.25 = 100 more, so day 148.
  const log = [choose(0, 'tools'), choose(firstTickOfDay(gameDay(49)), 'writing')];
  runUntil(world, log, firstTickOfDay(gameDay(149)), villageRules);
  const rate = dailyKnowledge(world);
  expect(rate).toBe(250);
  expect(discoveredOn(world, 'tools')).toBe(Math.ceil(RESEARCH.tools.cost / rate));
  expect(discoveredOn(world, 'writing')).toBe(48 + Math.ceil(RESEARCH.writing.cost / rate));
  expect(world.research).toBeNull();
  // Spent once, on completion: 37 knowledge left the island, and none is left waiting.
  expect(world.ledger.filter((e) => e.destination === 'external:research').reduce((s, e) => s + e.quantity, 0)).toBe(37_000);
  expect(auditLedger(world)).toEqual([]);
});

test('changing projects keeps the points: Pottery keeps its 5 while Tools is studied', () => {
  seq = 0;
  const world = createVillage('aurel');
  const log = [choose(0, 'pottery'), choose(firstTickOfDay(gameDay(21)), 'tools'), choose(firstTickOfDay(gameDay(31)), 'pottery')];
  runUntil(world, log.slice(0, 2), firstTickOfDay(gameDay(31)), villageRules);
  expect(pointsOf(world, 'pottery')).toBe(5000);
  expect(pointsOf(world, 'tools')).toBe(2500);
  runUntil(world, log.slice(2), firstTickOfDay(gameDay(71)), villageRules);
  // 5 kept, plus 40 more days at 0.25 = 15: Pottery completes at the close of day 70.
  expect(discoveredOn(world, 'pottery')).toBe(70);
  expect(pointsOf(world, 'tools')).toBe(2500);
});

test('Settlement opens after three Dawn discoveries; prerequisites and finished projects are refused', () => {
  seq = 0;
  const world = createVillage('aurel');
  const send = (project: ResearchId | null) => applyCommand(world, { type: 'SetResearch', seq: world.lastSequence + 1, tick: world.tick, project }, villageRules);
  expect(send('roads')).toEqual({ ok: false, reason: 'era-locked' });
  expect(send('writing')).toEqual({ ok: false, reason: 'needs-prerequisite' });
  expect(send('nope' as ResearchId)).toEqual({ ok: false, reason: 'unknown-research' });
  for (const project of ['tools', 'pottery'] as const) world.discoveries.push({ project, tick: world.tick });
  expect(eraOpen(world, 'settlement')).toBe(false);
  expect(send('tools')).toEqual({ ok: false, reason: 'already-discovered' });
  world.discoveries.push({ project: 'nets', tick: world.tick });
  expect(eraOpen(world, 'settlement')).toBe(true);
  expect(send('roads')).toEqual({ ok: true });
  expect(world.research).toBe('roads');
  expect(send(null)).toEqual({ ok: true });
  expect(world.research).toBeNull();
});

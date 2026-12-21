import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import { createVillage, knownFromStart, runUntil } from '@civilarium/sim-core';
import { citizenRules, classOf, drawClass, mobilityReport, proposalRow } from '../index.ts';

// Phase 3 Task 9: M08 Markov mobility (TDD section 04; decision 7).

test('rows are the TDD\'s, upward proposals scale by 1 + education/3, and masked classes drop out', () => {
  expect(proposalRow(1, 0, [true, true, true])).toEqual([0.12, 0.78, 0.10]);
  // Middle with education 3: upward ×2, so 0.12, 0.78, 0.20 over 1.10.
  const row = proposalRow(1, 3, [true, true, true]) ?? [];
  expect(row.map((p) => Math.round(p * 1e9) / 1e9)).toEqual([0.109090909, 0.709090909, 0.181818182]);
  expect(proposalRow(0, 0, [false, true, false])).toEqual([0, 1, 0]);
  expect(proposalRow(2, 1, [false, false, false])).toBeNull();
});

test('a draw lands on the running total and never on a masked class', () => {
  const row = [0.75, 0.23, 0.02];
  expect([drawClass(row, 0), drawClass(row, 0.7499), drawClass(row, 0.75), drawClass(row, 0.98), drawClass(row, 0.9999)]).toEqual([0, 0, 1, 2, 2]);
  expect(drawClass([0, 1, 0], 0.99)).toBe(1);
});

test('class: below 0.6 of the median is lower, above 1.6 upper; with no median, middle', () => {
  expect([classOf(59, 100), classOf(60, 100), classOf(160, 100), classOf(161, 100), classOf(5, 0)]).toEqual([0, 1, 1, 2, 1]);
});

test('after Currency each adult gets one draw a year, at their birth month close, and observed moves are kept apart', () => {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  runUntil(world, [], firstTickOfDay(gameDay(361)), citizenRules);
  const draws = world.events.filter((e) => e.kind === 'mobility');
  const people = new Set(draws.map((e) => e.subjectIds[0]));
  expect(draws.length).toBe(people.size);
  expect(draws.length).toBeGreaterThan(5);
  // Everyone was drawn at the month close of their birth month.
  for (const e of draws) {
    const c = world.citizens.find((x) => x.id === e.subjectIds[0]);
    const month = (d: number) => ((Math.floor((d - 1) / 30) % 12) + 12) % 12;
    expect(c && month(c.birthDay)).toBe(month(Math.floor(e.tick / 4) + 1));
  }
  const report = mobilityReport(world);
  const proposals = report.proposed.flat().reduce((s, n) => s + n, 0);
  expect(proposals + report.stayed).toBe(draws.length);
  // In the first year nobody has had two draws, so nothing has been observed yet.
  expect(report.observed.flat().reduce((s, n) => s + n, 0)).toBe(0);
});

test('before Currency nobody is drawn', () => {
  const world = createVillage('aurel');
  runUntil(world, [], firstTickOfDay(gameDay(361)), citizenRules);
  expect(world.events.some((e) => e.kind === 'mobility')).toBe(false);
});

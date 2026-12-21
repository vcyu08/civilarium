import { firstTickOfDay, gameDay, units } from '@civilarium/contracts';
import { createVillage } from '@civilarium/sim-core';
import type { ChronicleEntry } from '@civilarium/runtime/messages';
import { expect, test } from 'vitest';
import { entryText } from '../chronicle-words.ts';

// Phase 4 Task 10: each record kind reads as one sentence, made from the record each time.

const world = createVillage('aurel');
const elara = world.citizens.find((c) => c.name === 'Elara');
const farm = world.buildings.find((b) => b.type === 'farm');
const entry = (over: Partial<ChronicleEntry>): ChronicleEntry => ({
  key: 'k', tick: firstTickOfDay(gameDay(5)), day: 5, kind: 'birth', system: 'people', subjectIds: elara ? [elara.id] : [], householdIds: [],
  location: null, measurements: {}, record: { kind: 'event', id: 1 as never }, ...over,
});

test('a job change names the labor the old farm loses', () => {
  expect(entryText(entry({ kind: 'job-change', measurements: { from: farm?.id ?? 0, to: 99999, study: 1, outputLost: units(2) + 500 } }), world))
    .toBe('Elara left the farm to begin a course at a building since pulled down. The farm makes 2.5 food a day less without Elara\'s labor.');
});

test('policies, shortages and lapsed events read plainly', () => {
  expect(entryText(entry({ kind: 'policy', subjectIds: [], measurements: { policy: 5, value: 10, was: 0 } }), world)).toBe('The income tax (%) changed from 0 to 10.');
  expect(entryText(entry({ kind: 'shortage-began', measurements: { water: 1 } }), world)).toBe('Water ran short.');
  expect(entryText(entry({ kind: 'event-answer', measurements: { event: 0, lapsed: 1 } }), world)).toBe('A drought: no answer, so it lapsed.');
});

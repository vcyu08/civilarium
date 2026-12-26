import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { KNOWN_LIMITS, limitsMarkdown } from '../../packages/client/known-limits.ts';

// Phase 9 Task 12 (decision 10): one known limits page, in the game and in docs/. The game's data is the source; the
// page in docs/ is written from it (node tools/known-limits/write.ts), so the two cannot drift apart.

const page = new URL('../../docs/Civilarium_Known_Limits.md', import.meta.url);

test('the page in docs/ is the one the game shows', () => {
  expect(readFileSync(page, 'utf8')).toBe(limitsMarkdown(KNOWN_LIMITS));
});

test('it lists what decision 10 asks for', () => {
  expect(KNOWN_LIMITS.map((s) => s.heading)).toEqual([
    'Saves grow with history',
    'Numbers approved as they stood',
    'What the simulation does not model',
    'At most 300 people',
    'The rival is a small model',
    'Forecasts',
    'Browsers tested',
    'Look and sound',
    'Since 1.1',
    'Since 1.2',
  ]);
});

// Phase 9 decision 1: "The 10–50 hours come from replaying, not from new content, and the release notes say so."
test('it says the long play comes from replaying, not from new content', () => {
  const text = limitsMarkdown(KNOWN_LIMITS);
  expect(text).toContain('10 to 50 hours');
  expect(text).toContain('from replaying');
});

// Civilarium 1.1 decision 1: the known limits get a 1.1 note: what it adds, with the rules unchanged, and its own limits.
test('it carries the 1.1 note', () => {
  const text = limitsMarkdown(KNOWN_LIMITS);
  expect(text).toContain('The rules and their numbers are unchanged');
  expect(text).toContain('show no reason');
  expect(text).not.toContain('wording is a draft');
});

// 1.2: what it adds, and the lamp at dusk dropped (designer's decision, 2026-12-26).
test('it carries the 1.2 note', () => {
  const text = limitsMarkdown(KNOWN_LIMITS);
  expect(text).toContain('1.2 adds');
  expect(text).toContain('no lamp at night');
});

test('the markdown has a title, a heading for each section, its items and its table', () => {
  const text = limitsMarkdown([
    { heading: 'One', lines: ['A line.'], items: [{ lead: 'Lead.', text: 'Text.' }], table: { head: ['a', 'b'], rows: [['1', '2']] } },
  ]);
  expect(text).toBe('# Civilarium — Known limits\n\n' + KNOWN_LIMITS_INTRO_FOR_TEST + '\n\n## One\n\nA line.\n\n- **Lead.** Text.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
});

const KNOWN_LIMITS_INTRO_FOR_TEST = '*Civilarium 1.1, rules phase-6.1. The game shows this page from its start screen.*';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import { createVillage, runUntil } from '@civilarium/sim-core';
import { citizenRules, die } from '@civilarium/sim-systems';
import { announce } from '../announce.ts';
import { JobBoard } from '../job-board.tsx';
import { boardEntries } from '../jobs.ts';
import { TilePanel } from '../tile-panel.tsx';
import { dryWarning } from '../top-strip.tsx';
import { withDock } from './dock.ts';

const textOf = (markup: string): string => markup.replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();

test('an unstaffed dock explains itself on the board', () => {
  const { world } = withDock();
  const [entry] = boardEntries(world).filter((e) => e.vacancy.building.type === 'dock');
  expect(entry?.title).toMatch(/^Dock, Row \d+, cell \d+$/);
  expect(entry?.lines).toEqual([
    '3 places open', 'Best done by someone skilled in fishing. Anyone may take it.', 'Why: No path leads here from anyone\'s house. Build one.',
  ]);
  const board = textOf(renderToStaticMarkup(createElement(JobBoard, { world, onCommand: () => undefined })));
  expect(board).toContain('Job board');
  expect(board).toContain('Places offered: 3 of 3');
});

test('and on the map: its own panel gives the reason and leads to the board', () => {
  const { world, tile } = withDock();
  const panel = textOf(renderToStaticMarkup(createElement(TilePanel, {
    world, tile: tile as never, onCommand: () => undefined, onCitizen: () => undefined, onBoard: () => undefined,
  })));
  expect(panel).toContain('0 of 3 workers');
  expect(panel).toContain('No path leads here from anyone\'s house. Build one.');
  expect(panel).toContain('Open the job board');
});

test('a passive village is warned on day 331, with the gap and the stores', () => {
  const world = createVillage('aurel');
  runUntil(world, [], tick(firstTickOfDay(gameDay(330)) + 1), citizenRules);
  expect(dryWarning(world)).toBeNull();
  runUntil(world, [], tick(firstTickOfDay(gameDay(331)) + 1), citizenRules);
  expect(dryWarning(world)).toMatch(/^The dry season starts in 30 days\. For 90 days farms yield 40% less\. At today's harvest the village would be about [\d,.]+ food short over the season; [\d,.]+ is in store\.$/);
});

test('each life event is announced once, in words', () => {
  const world = createVillage('aurel');
  const since = world.events.at(-1)?.id ?? 0;
  const odo = world.citizens.find((c) => c.name === 'Odo');
  if (!odo) throw new Error('no Odo');
  die(world, odo.id);
  expect(announce(world, since)).toEqual(['Odo died.']);
  expect(announce(world, world.events.at(-1)?.id ?? 0)).toEqual([]);
});

// Civilarium 1.1 Task 2: an announced death says why.
test('an announced death from crowding says why', () => {
  const world = createVillage('aurel');
  const since = world.events.at(-1)?.id ?? 0;
  const odo = world.citizens.find((c) => c.name === 'Odo');
  if (!odo) throw new Error('no Odo');
  die(world, odo.id, 'water');
  expect(announce(world, since)).toEqual(['Odo died when the village had more people than its water could support.']);
});

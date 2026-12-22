import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { units } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { balance, createVillage, HALL } from '@civilarium/sim-core';
import { dockedStart, droughtStart, runDrought } from '../../../tools/headless/a02-drought.ts';
import { BuildTray } from '../build-tray.tsx';
import { FoodPanel } from '../food-panel.tsx';
import { TopStrip } from '../top-strip.tsx';
import { amount } from '../words.ts';

const textOf = (markup: string): string => markup.replace(/<(?:svg).*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const food = (world: World) => textOf(renderToStaticMarkup(createElement(FoodPanel, { world })));
const strip = (world: World) => textOf(renderToStaticMarkup(createElement(TopStrip, {
  world, speed: null, lag: 0, warning: null, foodOpen: false, savesOpen: false, onSaves: () => undefined, onFood: () => undefined, onSpeed: () => undefined,
  pinned: null, onFind: () => undefined, jobsOpen: false, onJobs: () => undefined,
  researchOpen: false, onResearch: () => undefined, budgetOpen: false, onBudget: () => undefined, chronicleOpen: false, onChronicle: () => undefined, laboratoryOpen: false, onLaboratory: () => undefined, waterOpen: false, onWater: () => undefined, hasRival: false, rivalOpen: false, onRival: () => undefined,
  settingsOpen: false, onSettings: () => undefined,
})));

test('A02 in the inspector: with a dock, the food left is what the headless run reports', () => {
  const world = dockedStart();
  expect(runDrought(world)).toBe(0);
  expect(amount(balance(world, HALL, 'food'))).toBe('1,166');
  expect(food(world)).toContain('In store 1,166 of 1,200');
  expect(food(world)).not.toContain('went without');
});

test('A02 in the inspector: without one, stores are empty and 184 meals were missed', () => {
  const world = droughtStart();
  runDrought(world);
  expect(food(world)).toContain('In store 0 of 1,200');
  expect(food(world)).toContain('The stores are empty');
  expect(food(world)).toContain('184 meals missed in all');
});

test('the inspector shows the day as harvest, meals and a forecast, and names the dry season', () => {
  const world = droughtStart();
  runDrought(world);
  expect(food(world)).toMatch(/Farm, cut by the dry season \+14\.4/);
  expect(food(world)).toMatch(/Eaten −14\.4/);
  expect(food(world)).toMatch(/Unmet 9\.6/);
});

test('on the first morning the inspector explains why there is nothing to show', () => {
  expect(food(createVillage('aurel'))).toContain('Meals and harvests are counted when a day ends');
});

test('the top strip shows day, people, and days of food and water', () => {
  expect(strip(createVillage('aurel'))).toMatch(/Day 1 People 20 Food 25 days Water 8 days/);
});

test('the tray explains what each locked or unaffordable building lacks', () => {
  const world = createVillage('aurel');
  const hall = world.accounts[HALL];
  if (hall) hall.wood = units(10);
  const tray = textOf(renderToStaticMarkup(createElement(BuildTray, { world, chosen: null, onChoose: () => undefined })));
  expect(tray).toMatch(/Dock Needs 6 more wood/);
  expect(tray).toMatch(/Granary Needs Pottery/);
  expect(tray).toMatch(/House 10 wood, 2 stone/);
});

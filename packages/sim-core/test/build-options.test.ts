import { expect, test } from 'vitest';
import { units } from '@civilarium/contracts';
import { buildOptions, forecast, judge } from '../build-options.ts';
import { stateHash } from '../hash.ts';
import { createVillage } from '../village.ts';
import { at, coast, inland, place, send, village } from './building.ts';

test('the tray lists costs, build days and jobs, and what is locked or too dear', () => {
  const options = buildOptions(village());
  const dock = options.find((o) => o.type === 'dock');
  expect(dock).toEqual({ type: 'dock', wood: units(16), stone: units(4), days: 6, jobs: 3, technology: null, missing: [] });
  expect(options.find((o) => o.type === 'granary')?.technology).toBe('pottery');
  expect(options.find((o) => o.type === 'path')).toMatchObject({ wood: units(1), days: 1, jobs: 0 });
  const poor = village();
  for (const account of Object.values(poor.accounts)) account.wood = units(10);
  expect(buildOptions(poor).find((o) => o.type === 'dock')?.missing).toEqual([{ commodity: 'wood', quantity: units(6) }]);
});

test('a judgement is the answer the engine then gives, and changes nothing', () => {
  for (const [recipe, tile] of [['dock', coast], ['dock', inland], ['farm', inland], ['farm', at(0, 0)], ['farm', at(3, -3)], ['granary', inland]] as const) {
    const world = village();
    const before = stateHash(world);
    const answer = judge(world, place(world, recipe, tile));
    expect(stateHash(world)).toBe(before);
    const real = send(world, place(world, recipe, tile));
    expect(answer).toEqual(real.ok ? { ok: true } : real);
  }
});

test('a judgement counts the cost', () => {
  const world = village();
  for (const account of Object.values(world.accounts)) account.stone = units(0);
  expect(judge(world, place(world, 'dock', coast))).toEqual({ ok: false, reason: 'insufficient-stone' });
});

test('the preview shows staffed yield, jobs and the walk', () => {
  // Five edges from the south house: 120 minutes there and back leave seven eighths of a day.
  expect(forecast(village(), 'dock', coast)).toEqual({ commodity: 'food', quantity: units(13.125), jobs: 3, idle: 3, walkMinutes: 60 });
  expect(forecast(village(), 'house', inland)).toBeNull();
  expect(forecast(createVillage('aurel'), 'dock', coast)).toBeNull();
});

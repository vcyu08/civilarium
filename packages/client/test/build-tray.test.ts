import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { createVillage } from '@civilarium/sim-core';
import { facilities } from '../../content/facilities.ts';
import { jobsOf } from '../../content/jobs.ts';
import { BuildTray } from '../build-tray.tsx';
import { workNames } from '../words.ts';

// 1.2 Task 5 (GDD section 06, the interface table: "job counts"): each tile says how many jobs its building offers,
// as the content tables give them; a path or a house offers none and says nothing. The number keeps its word (Task 3).

test('each tile shows the jobs of its building from the content tables', () => {
  const markup = renderToStaticMarkup(createElement(BuildTray, { world: createVillage('aurel'), chosen: null, onChoose: () => undefined }));
  const tiles = [...markup.matchAll(/<li>(.*?)<\/li>/g)].map(([, tile = '']) => ({
    name: /<b>(.*?)<\/b>/.exec(tile)?.[1],
    jobs: /<small class="jobs">(.*?)<\/small>/.exec(tile)?.[1] ?? null,
  }));
  const types = Object.keys(facilities) as (keyof typeof facilities)[];
  expect(tiles.map((t) => t.name)).toEqual([workNames.path, ...types.map((type) => workNames[type])]);
  expect(tiles[0]?.jobs).toBeNull();
  types.forEach((type, i) => {
    const n = jobsOf(type);
    expect(tiles[i + 1]?.jobs, workNames[type]).toBe(n === 0 ? null : `${n}\u00a0${n === 1 ? 'job' : 'jobs'}`);
  });
  expect(tiles.find((t) => t.name === workNames.farm)?.jobs).toBe('4\u00a0jobs');
  expect(tiles.find((t) => t.name === workNames.well)?.jobs).toBe('1\u00a0job');
});

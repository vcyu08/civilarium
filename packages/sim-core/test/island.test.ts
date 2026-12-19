import { expect, test } from 'vitest';
import type { IslandMap } from '@civilarium/contracts';
import { stateHash } from '../hash.ts';
import { aurelIsland, createIsland, MAX_RETRIES, selectIsland, startProblems } from '../island.ts';

const aurel = aurelIsland('aurel', { kind: 'aurel' });
const all = (map: IslandMap, from: string, to: 'grass' | 'forest' | 'rock'): IslandMap => ({
  ...map, tiles: map.tiles.map((t) => (t.terrain === from ? { ...t, terrain: to } : t)),
});

test('the seed "aurel" loads the hand-made map, which has a legal start', () => {
  expect(createIsland('aurel')).toEqual(aurel);
  expect(startProblems(aurel)).toEqual([]);
});

test('the Aurel start matches GDD section 02', () => {
  const count = (type: string) => aurel.sites.filter((s) => s.facility === type).length;
  expect(['hall', 'house', 'farm', 'well', 'lumberCamp'].map(count)).toEqual([1, 4, 1, 1, 1]);
});

test('each start requirement is enforced', () => {
  expect(startProblems(all(aurel, 'rock', 'grass'))).toContain('no reachable stone deposit');
  expect(startProblems(all(aurel, 'forest', 'grass'))).toContain('illegal lumberCamp site');
  expect(startProblems(all(aurel, 'grass', 'forest'))).toContain('no empty fertile tile');
  expect(startProblems({ ...aurel, tiles: aurel.tiles.map((t) => (t.neighbors.includes(null) ? { ...t, terrain: 'rock' } : t)) }))
    .toContain('no free coast');
  expect(startProblems({ ...aurel, paths: aurel.paths.slice(1) })).toContain('start paths are not connected');
  expect(startProblems({ ...aurel, river: aurel.river.slice(1) })).toContain('river does not separate two banks');
  expect(startProblems({ ...aurel, sites: aurel.sites.slice(1) })).toContain('wrong starting facilities');
});

test('a failed seed is retried 16 times, then falls back to Aurel and says so', () => {
  const tried: string[] = [];
  const map = selectIsland('doomed', (seed) => { tried.push(seed); return null; });
  expect(MAX_RETRIES).toBe(16);
  expect(tried).toHaveLength(17);
  expect(new Set(tried).size).toBe(17);
  expect(map.origin).toEqual({ kind: 'fallback' });
  expect(map.seed).toBe('doomed');
  expect(map.tiles).toEqual(aurel.tiles);
});

test('a later attempt is recorded', () => {
  const map = selectIsland('x', (seed) => (seed === 'x' ? null : aurel));
  expect(map.origin).toEqual({ kind: 'generated', attempt: 1 });
});

test('generated maps differ by seed and repeat exactly', () => {
  const hashes = Array.from({ length: 40 }, (_, i) => stateHash(createIsland(`seed-${i}`)));
  expect(new Set(hashes).size).toBe(40);
  expect(Array.from({ length: 40 }, (_, i) => stateHash(createIsland(`seed-${i}`)))).toEqual(hashes);
});

// Recorded from this generator, so every engine must build the same islands. They change only when the Aurel layout,
// the generator or the map format is changed on purpose.
test('maps are identical on every JavaScript engine', () => {
  expect(stateHash(createIsland('aurel'))).toBe('f90efe5a5f23d406f6c4f8edcffb9350de4a126e0e084e4b618bc766b9a47301');
  expect(stateHash(Array.from({ length: 50 }, (_, i) => stateHash(createIsland(`seed-${i}`)))))
    .toBe('21106cfe722838a10f6302cc03cb571068732d459691893ed5a3f3380d27da3c');
});

import { expect, test } from 'vitest';
import { tick } from '@civilarium/contracts';
import { philox4x32, randomFraction, randomUint32, seedKey, streams } from '../random.ts';

// Published known-answer vectors for Philox4x32-10 (Random123 kat_vectors).
test.each([
  [[0, 0, 0, 0], [0, 0], [0x6627e8d5, 0xe169c58d, 0xbc57ac4c, 0x9b00dbd8]],
  [
    [0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff], [0xffffffff, 0xffffffff],
    [0x408f276d, 0x41c83b0e, 0xa20bc7c6, 0x6d5451fd],
  ],
  [
    [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344], [0xa4093822, 0x299f31d0],
    [0xd16cfe09, 0x94fdcceb, 0x5001e420, 0x24126ea1],
  ],
] as const)('philox matches published vector %#', (counter, key, expected) => {
  expect(philox4x32(counter, key)).toEqual(expected);
});

// Published FNV-1a 64-bit vectors.
test.each([
  ['', [0x84222325, 0xcbf29ce4]],
  ['a', [0x8601ec8c, 0xaf63dc4c]],
  ['foobar', [0xf73967e8, 0x85944171]],
])('seed text %j hashes to its published FNV-1a value', (text, words) => {
  expect(seedKey(text)).toEqual(words);
});

const key = seedKey('aurel');
const draw = (stream: number, at: number, subject: number, index: number) =>
  randomUint32(key, stream, tick(at), subject, index);

test('a draw depends only on its key, not on earlier draws', () => {
  const first = draw(streams.weather, 5, 1, 0);
  draw(streams.decisions, 5, 1, 0);
  draw(streams.weather, 6, 1, 0);
  expect(draw(streams.weather, 5, 1, 0)).toBe(first);
});

test('changing any part of the key changes the draw', () => {
  const draws = [
    draw(streams.weather, 5, 1, 0), draw(streams.decisions, 5, 1, 0), draw(streams.weather, 6, 1, 0),
    draw(streams.weather, 5, 2, 0), draw(streams.weather, 5, 1, 1),
    randomUint32(seedKey('aurel2'), streams.weather, tick(5), 1, 0),
  ];
  expect(new Set(draws).size).toBe(draws.length);
});

test('fractions fill [0, 1) evenly', () => {
  const bins = new Array<number>(10).fill(0);
  for (let i = 0; i < 10_000; i += 1) {
    const x = randomFraction(key, streams.weather, tick(0), 0, i);
    if (!(x >= 0 && x < 1)) throw new Error(`out of range: ${x}`);
    const bin = Math.floor(x * 10);
    bins[bin] = (bins[bin] ?? 0) + 1;
  }
  for (const count of bins) expect(Math.abs(count - 1000)).toBeLessThan(150);
});

test('key parts that do not fit 32 bits are rejected, not wrapped', () => {
  expect(() => draw(streams.weather, 2 ** 32, 0, 0)).toThrow(RangeError);
  expect(() => draw(streams.weather, 0, -1, 0)).toThrow(RangeError);
  expect(() => draw(streams.weather, 0, 0, 0.5)).toThrow(RangeError);
});

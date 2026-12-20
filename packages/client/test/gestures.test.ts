import { beforeEach, expect, test } from 'vitest';
import { Gestures } from '../gestures.ts';

let seen: string[];
let hands: Gestures;
beforeEach(() => {
  seen = [];
  hands = new Gestures({
    tap: (x, y) => { seen.push(`tap ${x},${y}`); },
    pan: (dx, dy) => { seen.push(`pan ${dx},${dy}`); },
    zoom: (factor, x, y) => { seen.push(`zoom ${factor} at ${x},${y}`); },
  });
});

test('a press that barely moves is a tap', () => {
  hands.down(1, 100, 100);
  hands.move(1, 102, 101);
  hands.up(1);
  expect(seen).toEqual(['tap 100,100']);
});

test('a drag pans from where it began and is not a tap', () => {
  hands.down(1, 100, 100);
  hands.move(1, 110, 100);
  hands.move(1, 115, 98);
  hands.up(1);
  expect(seen).toEqual(['pan 10,0', 'pan 5,-2']);
});

test('two fingers zoom about their middle, pan together, and never tap', () => {
  hands.down(1, 100, 100);
  hands.down(2, 200, 100);
  hands.move(2, 300, 100);
  hands.up(2);
  hands.up(1);
  expect(seen).toEqual(['pan 50,0', 'zoom 2 at 200,100']);
});

test('after a pinch, the finger left behind pans without a jump', () => {
  hands.down(1, 100, 100);
  hands.down(2, 200, 100);
  hands.up(2);
  hands.move(1, 104, 100);
  expect(seen).toEqual(['pan 4,0']);
});

test('a cancelled press does nothing', () => {
  hands.down(1, 100, 100);
  hands.cancel(1);
  hands.up(1);
  expect(seen).toEqual([]);
});

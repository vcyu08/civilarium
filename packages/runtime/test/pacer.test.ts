import { expect, test } from 'vitest';
import { MAX_TICKS_PER_PUMP, Pacer } from '../pacer.ts';

test('1x runs a day a second, and 5x and 20x run that many times faster', () => {
  for (const speed of [1, 5, 20] as const) {
    const pacer = new Pacer();
    pacer.setSpeed(speed, 0);
    let ticks = 0;
    for (let now = 10; now <= 10_000; now += 10) ticks += pacer.take(now);
    expect(ticks).toBe(10 * 4 * speed);
    expect(pacer.lag).toBe(0);
  }
});

test('partial ticks are kept, whatever the gaps between frames', () => {
  const pacer = new Pacer();
  pacer.setSpeed(1, 0);
  expect([100, 249, 250, 499, 760].map((now) => pacer.take(now))).toEqual([0, 0, 1, 0, 2]);
});

test('a long stall is caught up over several frames and shown as lag, never dropped', () => {
  const pacer = new Pacer();
  pacer.setSpeed(20, 0);
  expect(pacer.take(1000)).toBe(MAX_TICKS_PER_PUMP);
  expect(pacer.lag).toBe(80 - MAX_TICKS_PER_PUMP);
  let total = MAX_TICKS_PER_PUMP;
  while (pacer.lag > 0) total += pacer.take(1000);
  expect(total).toBe(80);
});

test('time spent paused does not count', () => {
  const pacer = new Pacer();
  expect(pacer.take(5_000)).toBe(0);
  pacer.setSpeed(1, 5_000);
  expect(pacer.take(5_250)).toBe(1);
  pacer.pause(5_400);
  expect(pacer.take(90_000)).toBe(0);
  pacer.setSpeed(1, 90_000);
  // 150 ms had built up before the pause.
  expect(pacer.take(90_099)).toBe(0);
  expect(pacer.take(90_100)).toBe(1);
});

test('changing speed counts the time before it at the old speed', () => {
  const pacer = new Pacer();
  pacer.setSpeed(1, 0);
  pacer.setSpeed(20, 1_000);
  expect(pacer.take(1_000)).toBe(4);
});

import { expect, test } from 'vitest';
import { groundAt, MAX_SCALE, MIN_SCALE, pan, reveal, startView, toScreen, turnAngle, zoom } from '../camera.ts';
import type { View } from '../camera.ts';

const size = { width: 1000, height: 700 };
const views: View[] = [0, 1, 2, 3, 4, 5].map((step) => ({ x: 1, z: -2, scale: 50, yaw: turnAngle(step) }));

test('a ground point and its place on screen convert both ways, whatever the rotation', () => {
  for (const view of views) {
    const ground = groundAt(view, size, 320, 410);
    const screen = toScreen(view, size, ground);
    expect(screen.x).toBeCloseTo(320, 9);
    expect(screen.y).toBeCloseTo(410, 9);
  }
});

test('dragging keeps the same ground under the pointer', () => {
  for (const view of views) {
    const held = groundAt(view, size, 500, 350);
    const after = groundAt(pan(view, 40, -25), size, 540, 325);
    expect(after.x).toBeCloseTo(held.x, 9);
    expect(after.z).toBeCloseTo(held.z, 9);
  }
});

test('zooming keeps the same ground under the pointer', () => {
  for (const view of views) {
    const held = groundAt(view, size, 620, 300);
    const closer = zoom(view, size, 1.4, 620, 300);
    expect(closer.scale).toBeCloseTo(70, 9);
    const after = groundAt(closer, size, 620, 300);
    expect(after.x).toBeCloseTo(held.x, 9);
    expect(after.z).toBeCloseTo(held.z, 9);
  }
});

test('zoom and pan stop at their limits', () => {
  const view = startView(size);
  expect(zoom(view, size, 1000, 500, 350).scale).toBe(MAX_SCALE);
  expect(zoom(view, size, 0.0001, 500, 350).scale).toBe(MIN_SCALE);
  const far = pan(view, 1e6, 1e6);
  expect(Math.hypot(far.x, far.z)).toBeLessThan(12);
});

test('a cell chosen from the list is brought into view, and one already in view moves nothing', () => {
  const close = { ...startView(size), scale: 160 };
  expect(reveal(close, size, { x: 0.5, z: 0.5 })).toBe(close);
  const corner = { x: 6, z: 5 };
  for (const covered of [{ left: 0, bottom: 0 }, { left: 330, bottom: 0 }, { left: 0, bottom: 400 }]) {
    const moved = toScreen(reveal(close, size, corner, covered), size, corner);
    expect(moved.x).toBeGreaterThan(covered.left);
    expect(moved.x).toBeLessThan(size.width);
    expect(moved.y).toBeGreaterThan(0);
    expect(moved.y).toBeLessThan(size.height - covered.bottom);
  }
});

test('six turns of 60 degrees come back to the start', () => {
  expect(turnAngle(6) - turnAngle(0)).toBeCloseTo(2 * Math.PI, 12);
  expect(turnAngle(1) - turnAngle(0)).toBeCloseTo(Math.PI / 3, 12);
});

test('a phone starts close enough to see a worker', () => {
  expect(startView({ width: 390, height: 700 }).scale * Math.sqrt(3)).toBeGreaterThanOrEqual(72);
});

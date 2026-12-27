import { afterEach, beforeEach, expect, test } from 'vitest';
import { id } from '@civilarium/contracts';
import type { BuildableType, BuildingId, ProjectId, World } from '@civilarium/contracts';
import { createVillage, HALL } from '@civilarium/sim-core';
import { stateCues } from '../cues.ts';
import { centerOf, groundOf } from '../layout.ts';
import { MapScene } from '../scene.ts';

let canvas: HTMLCanvasElement;
let scene: MapScene;
beforeEach(() => {
  canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:800px;height:600px';
  document.body.append(canvas);
  scene = new MapScene(canvas);
  scene.resize(800, 600, 1);
});
afterEach(() => { scene.dispose(); canvas.remove(); });

const types: readonly BuildableType[] = ['house', 'farm', 'well', 'lumberCamp', 'quarry', 'dock'];

/** Every cell built or planned on, with every Phase 1 piece, so this is the most the scene can be asked to draw. */
function crowded(): World {
  const world = createVillage('aurel');
  const taken = new Set(world.buildings.map((b) => b.tileId));
  const free = world.map.tiles.filter((t) => !taken.has(t.id) && t.terrain !== 'forest');
  free.forEach((tile, i) => {
    const type = types[i % types.length] ?? 'house';
    if (i % 2 === 0) world.buildings.push({ id: id<BuildingId>(1000 + i), type, tileId: tile.id, assignedIds: [], remainder: 0 });
    else {
      world.queue.push({ id: id<ProjectId>(1000 + i), state: i % 4 === 1 ? 'active' : 'queued', crewDays: 4, type: types[(i >> 1) % types.length] ?? 'house', tileId: tile.id });
    }
  });
  const [river] = world.map.river;
  if (river) world.queue.push({ id: id<ProjectId>(5000), state: 'queued', crewDays: 4, type: 'bridge', edge: river });
  world.queue.push({ id: id<ProjectId>(5001), state: 'queued', crewDays: 4, type: 'path', edge: [id(1), id(2)] });
  return world;
}

test('the village is drawn in under 100 draw calls', () => {
  scene.setWorld(createVillage('aurel'));
  for (let i = 0; i < 60; i += 1) scene.render(i * 100);
  expect(scene.drawCalls).toBeGreaterThan(5);
  expect(scene.drawCalls).toBeLessThan(100);
});

test('an island with every cell in use is still drawn in under 100 draw calls', () => {
  const world = crowded();
  scene.setWorld({ ...world, tick: 1440 as World['tick'] });
  scene.select(world.map.tiles.slice(0, 2).map((t) => t.id));
  let most = 0;
  for (let i = 0; i < 100; i += 1) { scene.render(i * 100); most = Math.max(most, scene.drawCalls); }
  expect(most).toBeGreaterThan(30);
  expect(most).toBeLessThan(100);
  console.info(`every cue at once: ${most} draw calls`);
});

test('previews and refusals stay within the draw budget and clear away', () => {
  const world = crowded();
  scene.setWorld(world);
  scene.render(0);
  const before = scene.drawCalls;
  const tile = world.map.tiles[45];
  const [edge] = world.map.river;
  if (!tile || !edge) throw new Error('no map');
  for (const preview of [
    { site: { type: 'dock', tile: tile.id }, allowed: true }, { site: { type: 'dock', tile: tile.id }, allowed: false }, { site: { edge }, allowed: true },
  ] as const) {
    scene.setPreview(preview);
    scene.render(0);
    expect(scene.drawCalls).toBeGreaterThan(before);
    expect(scene.drawCalls).toBeLessThan(100);
  }
  scene.setPreview(null);
  scene.render(0);
  expect(scene.drawCalls).toBe(before);
});

test('tapping a cell picks that cell from all six sides', () => {
  const world = createVillage('aurel');
  scene.setWorld(world);
  let now = 0;
  for (let turn = 0; turn < 6; turn += 1) {
    for (let i = 0; i < 20; i += 1) scene.render(now += 50);
    for (const tile of world.map.tiles) {
      const { x, z } = centerOf(tile);
      const screen = scene.screenOf({ x, y: groundOf(tile), z });
      expect(scene.pick(screen.x, screen.y)).toBe(tile.id);
    }
    scene.turn(1);
  }
});

test('the sea is not a cell', () => {
  scene.setWorld(createVillage('aurel'));
  scene.render(0);
  expect(scene.pick(2, 2)).toBeNull();
});

test('the canvas shows the palette colors exactly', () => {
  scene.setWorld(createVillage('aurel'));
  scene.render(0);
  const gl = canvas.getContext('webgl2');
  if (!gl) throw new Error('no WebGL');
  const pixel = new Uint8Array(4);
  gl.readPixels(2, 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  expect([...pixel.slice(0, 3)]).toEqual([0x3e, 0x8f, 0xb5]);
});

/** Aurel's crowded island with 60 residents: the founders and forty more who share their houses, some of them ill. */
function sixty(): World {
  const world = crowded();
  const founders = world.citizens.filter((c) => c.status === 'living');
  for (let i = 0; world.citizens.length < 60; i += 1) {
    const like = founders[i % founders.length];
    if (!like) break;
    world.citizens.push({ ...like, id: id(9000 + i), workplaceId: null, study: null, illnessUntil: i % 7 === 0 ? (world.tick + 40) as World['tick'] : null });
  }
  return world;
}

test('Task 12: 60 residents out of doors, with cloths on sick doors, stay under 100 draw calls', async () => {
  const { outings, sickHomes } = await import('@civilarium/runtime/messages');
  const world = sixty();
  expect(world.citizens.filter((c) => c.status === 'living')).toHaveLength(60);
  expect(outings(world).length).toBeGreaterThan(45);
  expect(sickHomes(world).length).toBeGreaterThan(0);
  scene.setWorld(world);
  let most = 0;
  for (let i = 0; i < 100; i += 1) { scene.render(i * 100); most = Math.max(most, scene.drawCalls); }
  expect(most).toBeLessThan(100);
  console.info(`every cue at once: ${most} draw calls`);
});

// Phase 7 Task 9: an overlay is one more sheet, drawn with its panel and cleared with it.
test('an overlay costs one draw call and clears away', () => {
  const world = createVillage('aurel');
  scene.setWorld(world);
  scene.render(0);
  const before = scene.drawCalls;
  const cells = world.map.tiles.slice(0, 5).map((t, i) => ({ tileId: t.id, level: i * 250 }));
  scene.setOverlay({ kind: 'tint', cells, legend: '' });
  scene.render(100);
  expect(scene.drawCalls).toBe(before + 1);
  scene.setOverlay({ kind: 'ring', cells, legend: '' });
  scene.render(200);
  expect(scene.drawCalls).toBe(before + 1);
  scene.setOverlay(null);
  scene.render(300);
  expect(scene.drawCalls).toBe(before);
});

// 1.2 Task 7: with every cue showing at once (tools at every farm, sacks and empty crates at the hall, smoke from
// lived-in houses), the crowded island still draws in under 100 calls.
test('every state cue at once stays under 100 draw calls', () => {
  const world = crowded();
  for (const farm of world.buildings.filter((b) => b.type === 'farm')) Object.assign(farm, { assignedIds: [] });
  const houses = world.buildings.filter((b) => b.type === 'house');
  world.citizens.forEach((c, i) => { const house = houses[i % houses.length]; if (house) Object.assign(c, { homeId: house.id }); });
  const hall = world.accounts[HALL];
  if (hall) world.accounts[HALL] = { ...hall, food: 1000 as typeof hall.food };
  const cues = stateCues(world);
  expect([cues.tools.length, cues.sacks.length, cues.crates.length, cues.smoke.length]).toEqual([expect.any(Number), 1, 2, expect.any(Number)]);
  expect(Math.min(cues.tools.length, cues.smoke.length)).toBeGreaterThan(0);
  scene.setWorld(world);
  let most = 0;
  for (let i = 0; i < 30; i += 1) { scene.render(i * 100); most = Math.max(most, scene.drawCalls); }
  expect(most).toBeLessThan(100);
  console.info(`every cue at once: ${most} draw calls`);
});

// 1.2 Task 8: the scene's ambient pieces move from frame to frame, and stand still under reduced motion.
test('smoke and ripples move, and stop under reduced motion', () => {
  scene.setWorld(createVillage('aurel'));
  scene.render(0);
  scene.render(700);
  const moving = scene.ambient;
  scene.render(1400);
  expect(scene.ambient).not.toEqual(moving);
  expect(scene.ambient.length).toBeGreaterThan(0);
  scene.reducedMotion = true;
  scene.render(2100);
  const still = scene.ambient;
  scene.render(2800);
  expect(scene.ambient).toEqual(still);
  expect(scene.drawCalls).toBeLessThan(100);
});

// Item 4 of the Three.js review: smoke is see-through and casts no shadow, so it takes one draw call, not two.
test('smoke takes one draw call and no shadow', () => {
  const world = createVillage('aurel');
  scene.setWorld(world);
  scene.render(0);
  const withSmoke = scene.drawCalls;
  for (const c of world.citizens) Object.assign(c, { deficits: { food: 1000, water: 0 } });
  scene.setWorld({ ...world, tick: world.tick });
  scene.render(16);
  expect(withSmoke - scene.drawCalls).toBe(1);
});

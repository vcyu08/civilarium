import type { TileId } from '@civilarium/contracts';
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { rgb } from './palette.ts';

export type Vec = readonly [number, number, number];

export interface Face {
  /** Convex, counterclockwise seen from outside. */
  readonly points: readonly Vec[];
  readonly color: string;
  /** Null for ground, which keeps its exact color whatever the light. */
  readonly normal: Vec | null;
  /** The cell a tap on this face picks. */
  readonly tile?: TileId;
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const middle = (points: readonly Vec[]): Vec => {
  const sum = points.reduce<Vec>((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]], [0, 0, 0]);
  return [sum[0] / points.length, sum[1] / points.length, sum[2] / points.length];
};

/** A face turned so that it can be seen from the given side. */
function facing(points: readonly Vec[], color: string, outward: Vec): Face {
  const [a, b, c] = points;
  if (!a || !b || !c) throw new Error('a face needs three points');
  const n = cross(sub(b, a), sub(c, a));
  const length = Math.hypot(...n) || 1;
  const normal: Vec = [n[0] / length, n[1] / length, n[2] / length];
  return dot(normal, outward) >= 0
    ? { points, color, normal }
    : { points: [...points].reverse(), color, normal: [-normal[0], -normal[1], -normal[2]] };
}

/** A convex solid from the outlines of its sides, in any order. */
function solid(sides: readonly (readonly Vec[])[], color: string): Face[] {
  const center = middle(sides.flat());
  return sides.map((points) => facing(points, color, sub(middle(points), center)));
}

/** Level ground. */
export const ground = (points: readonly Vec[], color: string): Face => ({ ...facing(points, color, [0, 1, 0]), normal: null });

/** Ground with sides down to `floor`. */
export function slab(top: readonly Vec[], floor: number, color: string, sideColor = color): Face[] {
  const center = middle(top);
  const sides = top.map((a, i) => {
    const b = top[(i + 1) % top.length] ?? a;
    const out = sub(middle([a, b]), center);
    return facing([a, b, [b[0], floor, b[2]], [a[0], floor, a[2]]], sideColor, [out[0], 0, out[2]]);
  });
  return [ground(top, color), ...sides];
}

/** A box standing on y. */
export function box(x: number, y: number, z: number, w: number, h: number, d: number, color: string): Face[] {
  const at = (sx: number, top: number, sz: number): Vec => [x + (sx * w) / 2, y + top * h, z + (sz * d) / 2];
  const ring = (top: number): [Vec, Vec, Vec, Vec] => [at(-1, top, -1), at(1, top, -1), at(1, top, 1), at(-1, top, 1)];
  const [a, b, c, e] = ring(0);
  const [A, B, C, E] = ring(1);
  return solid([[a, b, c, e], [A, B, C, E], [a, b, B, A], [b, c, C, B], [c, e, E, C], [e, a, A, E]], color);
}

/** A gable roof with its ridge along x. */
export function gable(x: number, y: number, z: number, w: number, h: number, d: number, color: string): Face[] {
  const at = (sx: number, sz: number): Vec => [x + (sx * w) / 2, y, z + (sz * d) / 2];
  const [r0, r1]: [Vec, Vec] = [[x - w / 2, y + h, z], [x + w / 2, y + h, z]];
  return solid([
    [at(-1, 1), at(1, 1), r1, r0], [at(-1, -1), at(1, -1), r1, r0], [at(-1, -1), at(-1, 1), r0], [at(1, -1), at(1, 1), r1],
    [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)],
  ], color);
}

export function ring(x: number, y: number, z: number, sides: number, radius: number, turn = 0): Vec[] {
  return Array.from({ length: sides }, (_, i): Vec => {
    const t = turn + (i * 2 * Math.PI) / sides;
    return [x + radius * Math.cos(t), y, z + radius * Math.sin(t)];
  });
}

/** A drum, or a cone when the upper radius is 0. */
export function drum(x: number, y: number, z: number, sides: number, r0: number, r1: number, h: number, color: string, turn = 0): Face[] {
  const low = ring(x, y, z, sides, r0, turn);
  const high = r1 > 0 ? ring(x, y + h, z, sides, r1, turn) : [];
  const tip: Vec = [x, y + h, z];
  const walls = low.map((a, i): Vec[] => {
    const j = (i + 1) % sides;
    const [b, c, d] = [low[j] ?? a, high[j], high[i]];
    return c && d ? [a, b, c, d] : [a, b, tip];
  });
  return solid([low, ...(high.length > 0 ? [high] : []), ...walls], color);
}

/** Corners of a pointy-top cell. Corners i and i + 1 bound the side that faces direction i + 1. */
export const hexagon = (x: number, y: number, z: number, radius = 1): Vec[] => ring(x, y, z, 6, radius, Math.PI / 6);

export function toGeometry(faces: readonly Face[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  for (const face of faces) {
    const [first, ...rest] = face.points;
    if (!first) continue;
    for (let i = 1; i < rest.length; i += 1) {
      for (const point of [first, rest[i - 1], rest[i]]) {
        if (!point) continue;
        position.push(...point);
        normal.push(...(face.normal ?? [0, 0, 0]));
        color.push(...rgb(face.color));
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3));
  return geometry;
}

/** The cell of each triangle that `toGeometry` makes, in order. */
export const tilesOfTriangles = (faces: readonly Face[]): (TileId | null)[] =>
  faces.flatMap((face) => Array.from({ length: face.points.length - 2 }, () => face.tile ?? null));

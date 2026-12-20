import { bridge, CROP_ROWS, cropRow, cropRowAt, farmBed, models } from './models.ts';
import { mix, palette } from './palette.ts';
import { box, ground, hexagon } from './shapes.ts';
import type { Face, Vec } from './shapes.ts';
import type { BuildOption } from '@civilarium/runtime/messages';

const TURN = Math.PI / 6;
const TILT = Math.SQRT1_2;
const SUN: Vec = [-0.34, 0.906, 0.25];

/** Turned as the opening view is: x to the right, y up and z toward the viewer. */
const turned = ([x, y, z]: Vec): Vec => [x * Math.cos(TURN) - z * Math.sin(TURN), y, x * Math.sin(TURN) + z * Math.cos(TURN)];
const depth = ([, y, z]: Vec): number => (z + y) * TILT;

function facesOf(type: BuildOption['type']): Face[] {
  if (type === 'path') return box(0, 0, 0, 1.6, 0.02, 0.22, palette.path);
  if (type === 'bridge') return [ground([[-0.2, 0.001, -0.8], [0.2, 0.001, -0.8], [0.2, 0.001, 0.8], [-0.2, 0.001, 0.8]], palette.river), ...bridge()];
  if (type !== 'farm') return models[type]();
  const rows = Array.from({ length: CROP_ROWS }, (_, row) => cropRow(false)
    .map((face): Face => ({ ...face, points: face.points.map(([x, y, z]): Vec => [x, y, z + cropRowAt(row)]) })));
  return [...farmBed(false), ...rows.flat()];
}

/** A hexagon with the piece drawn on it, from the same model the map uses (GDD section 06). */
export function Icon({ type }: { readonly type: BuildOption['type'] }) {
  const cell = ground(hexagon(0, 0, 0), palette.grass);
  const drawn = [cell, ...facesOf(type)
    .map((face) => ({ face, normal: turned(face.normal ?? [0, 1, 0]) }))
    .filter(({ normal }) => normal[1] + normal[2] > 0.001)
    .map(({ face, normal }) => ({
      ...face,
      color: face.normal === null ? face.color
        : mix('#000000', face.color, 0.62 + 0.38 * Math.max(0, normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2])),
      depth: face.points.reduce((total, p) => total + depth(turned(p)), 0) / face.points.length,
    }))
    .sort((a, b) => a.depth - b.depth)];
  return (
    <svg viewBox="-1.05 -0.95 2.1 1.75" aria-hidden="true">
      {drawn.map((face, i) => (
        <polygon key={i} fill={face.color} stroke={face.color} strokeWidth={0.01} points={face.points.map((point) => {
          const [x, y, z] = turned(point);
          return `${x.toFixed(3)},${((z - y) * TILT).toFixed(3)}`;
        }).join(' ')} />
      ))}
    </svg>
  );
}

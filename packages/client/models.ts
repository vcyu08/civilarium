import type { BuildingType } from '@civilarium/contracts';
import { palette as c } from './palette.ts';
import { box, drum, gable } from './shapes.ts';
import type { Face } from './shapes.ts';

// The pieces of docs/Civilarium_Style_Sheet.html, centered on their cell and standing on y = 0.

const house = (): Face[] => [
  ...box(0, 0, 0, 0.66, 0.36, 0.5, c.wall), ...gable(0, 0.36, 0, 0.78, 0.34, 0.62, c.homeRoof),
  ...box(0.06, 0, 0.255, 0.14, 0.25, 0.02, c.timberDark), ...box(-0.2, 0.46, 0.12, 0.1, 0.26, 0.1, c.stone),
];

const hall = (): Face[] => [
  ...box(0, 0, 0, 1.02, 0.08, 0.8, c.stone), ...box(0, 0.08, 0, 0.9, 0.42, 0.62, c.wall), ...gable(0, 0.5, 0, 1.04, 0.36, 0.78, c.hallRoof),
  ...box(0, 0.08, 0.315, 0.2, 0.3, 0.02, c.timberDark),
  ...[-0.28, 0.28].flatMap((x) => box(x, 0.2, 0.315, 0.1, 0.14, 0.02, c.timber)),
  ...box(0.56, 0, 0.46, 0.035, 1, 0.035, c.timberDark), ...box(0.69, 0.82, 0.46, 0.24, 0.15, 0.02, c.cream),
];

/** The soil and fence. Crop rows are pieces of their own, one for each worker. */
export const farmBed = (dry: boolean): Face[] => [
  ...box(0, 0, 0, 1.24, 0.04, 1, dry ? c.soilDry : c.soil),
  ...(dry ? ([[-0.4, -0.24, 0.3], [0.1, 0, 0.3], [0.36, 0.24, 0.26], [-0.2, 0.12, 0.3]] as const)
    .flatMap(([x, z, length]) => box(x, 0.04, z, length, 0.012, 0.025, c.crack)) : []),
  ...([[-0.62, 0.5], [0, 0.5], [0.62, 0.5], [-0.62, -0.5], [0.62, -0.5]] as const)
    .flatMap(([x, z]) => box(x, 0, z, 0.05, 0.16, 0.05, c.timber)),
  ...box(0, 0.09, 0.5, 1.24, 0.03, 0.025, c.timber),
];
export const CROP_ROWS = 4;
export const cropRowAt = (row: number): number => -0.36 + row * 0.24;
export const cropRow = (dry: boolean): Face[] => box(0, 0.04, 0, 1.12, 0.12, 0.12, dry ? c.cropDry : c.crop);

const well = (): Face[] => [
  ...drum(0, 0, 0, 8, 0.26, 0.26, 0.17, c.stone), ...drum(0, 0.17, 0, 8, 0.19, 0.19, 0.01, c.river),
  ...[-0.23, 0.23].flatMap((x) => box(x, 0.1, 0, 0.05, 0.36, 0.05, c.timber)), ...gable(0, 0.44, 0, 0.64, 0.16, 0.4, c.timberDark),
];

const lumberCamp = (): Face[] => [
  ...[-0.24, 0.3].flatMap((x) => box(x, 0, -0.14, 0.04, 0.34, 0.04, c.timberDark)), ...box(0.03, 0, -0.3, 0.6, 0.36, 0.06, c.timber),
  ...gable(0.03, 0.34, -0.2, 0.74, 0.18, 0.46, c.timberDark),
  ...([[0, 0.24], [0, 0.35], [0.1, 0.295]] as const).flatMap(([y, z]) => box(0, y, z, 0.6, 0.1, 0.1, c.timber)),
  ...drum(-0.46, 0, 0.1, 7, 0.1, 0.1, 0.12, c.timber),
];

const quarry = (): Face[] => [
  ...box(-0.1, 0, -0.2, 0.8, 0.3, 0.34, c.boulder), ...box(-0.22, 0, 0.04, 0.5, 0.16, 0.2, c.stone),
  ...box(0.3, 0, 0.3, 0.2, 0.16, 0.18, c.stone), ...box(0.08, 0, 0.36, 0.18, 0.13, 0.16, c.stone),
  ...box(0.38, 0, -0.04, 0.05, 0.6, 0.05, c.timberDark), ...box(0.26, 0.56, -0.04, 0.36, 0.05, 0.05, c.timberDark),
];

/** The pier runs toward +x. Its posts are long enough to reach the water from a hill. */
const dock = (): Face[] => [
  ...box(-0.1, 0, -0.2, 0.44, 0.3, 0.34, c.timber), ...gable(-0.1, 0.3, -0.2, 0.54, 0.2, 0.44, c.timberDark),
  ...[0.95, 1.4].flatMap((x) => box(x, -0.42, 0.2, 0.06, 0.44, 0.26, c.timberDark)), ...box(0.68, 0.02, 0.2, 1.56, 0.05, 0.28, c.timber),
];
/** Beside the pier, with y = 0 at the water. */
export const boat = (): Face[] => [
  ...box(1.16, 0.02, -0.2, 0.5, 0.1, 0.2, c.wall), ...box(1.16, 0.12, -0.2, 0.03, 0.46, 0.03, c.timberDark),
  ...box(1.28, 0.25, -0.2, 0.2, 0.26, 0.02, c.cream),
];

/** PHASE-3: these are locked in Phase 1, so this plain block should never be seen. Each gets a piece with its phase. */
const unfinished = (): Face[] => box(0, 0, 0, 0.7, 0.4, 0.6, c.stone);

export const models: Readonly<Record<BuildingType, () => Face[]>> = {
  house, hall, farm: () => farmBed(false), well, lumberCamp, quarry, dock,
  granary: unfinished, market: unfinished, school: unfinished, workshop: unfinished, clinic: unfinished,
};

export const tree = (): Face[] => [
  ...drum(0, 0, 0, 6, 0.05, 0.05, 0.14, c.trunk), ...drum(0, 0.12, 0, 7, 0.23, 0, 0.34, c.tree), ...drum(0, 0.3, 0, 7, 0.17, 0, 0.3, c.tree),
];

export const boulders = (): Face[] => [
  ...drum(-0.25, 0, -0.15, 6, 0.36, 0.2, 0.4, c.boulder, 0.4), ...drum(0.3, 0, 0.05, 5, 0.27, 0.12, 0.28, c.stone, 0.9),
  ...drum(-0.1, 0, 0.4, 5, 0.18, 0.1, 0.16, c.boulder, 0.2),
];

/** Spans the river along x, with its deck top at y = 0.06. */
export const bridge = (): Face[] => [
  ...box(0, 0, 0, 0.62, 0.06, 0.3, c.timber), ...[-0.15, 0.15].flatMap((z) => box(0, 0.06, z, 0.62, 0.09, 0.03, c.timberDark)),
];

/** The corner posts that show work has started. */
export const posts = (): Face[] =>
  ([[-0.45, -0.4], [0.45, -0.4], [0.45, 0.4], [-0.45, 0.4]] as const).flatMap(([x, z]) => box(x, 0, z, 0.05, 0.42, 0.05, c.timber));

/** GDD section 04: circles are reserved for citizens, so each one stands on a cream disc. */
const figure = (tunic: string, skin: string): Face[] => [
  ...drum(0, 0.004, 0, 12, 0.15, 0.15, 0.006, c.cream),
  ...drum(0, 0, 0, 6, 0.1, 0.065, 0.25, tunic), ...drum(0, 0.25, 0, 8, 0.07, 0.085, 0.085, skin), ...drum(0, 0.335, 0, 8, 0.085, 0.04, 0.085, skin),
];
/** A cloth hung on the door of a house with someone ill inside (GDD section 04). */
export const cloth = (): Face[] => box(0.06, 0.1, 0.272, 0.12, 0.14, 0.015, c.refuse);

export const figures: readonly (() => Face[])[] = [
  () => figure(c.tunicB, c.skinA), () => figure(c.tunicA, c.skinB), () => figure(c.tunicC, c.skinC),
];

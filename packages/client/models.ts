import type { BuildingType } from '@civilarium/contracts';
import { palette as c } from './palette.ts';
import { box, drum, gable, ground, ring } from './shapes.ts';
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

// The five buildings research opens, in the style sheet's manner and palette. Not yet on the style sheet; approved as they stand
// (Phase 9 Task 10).

/** A long schoolroom with a slate roof, a door and a cream board by it. */
const school = (): Face[] => [
  ...box(0, 0, 0, 0.86, 0.36, 0.54, c.wall), ...gable(0, 0.36, 0, 0.96, 0.3, 0.66, c.hallRoof),
  ...box(-0.18, 0, 0.275, 0.14, 0.25, 0.02, c.timberDark), ...box(0.18, 0.12, 0.275, 0.26, 0.16, 0.02, c.ink),
  ...box(0.36, 0.66, 0, 0.05, 0.16, 0.05, c.timberDark),
];

/** A round store on a stone footing, with a conical roof and sacks at the door. */
const granary = (): Face[] => [
  ...drum(0, 0, 0, 8, 0.36, 0.36, 0.08, c.stone), ...drum(0, 0.08, 0, 8, 0.3, 0.3, 0.34, c.wall),
  ...drum(0, 0.42, 0, 8, 0.38, 0, 0.3, c.homeRoof),
  ...([[-0.12, 0.36], [0.08, 0.38]] as const).flatMap(([x, z]) => drum(x, 0, z, 6, 0.08, 0.06, 0.12, c.crop)),
];

/** An open stall: four posts, a striped awning and a table of goods. */
const market = (): Face[] => [
  ...([[-0.36, -0.26], [0.36, -0.26], [-0.36, 0.26], [0.36, 0.26]] as const).flatMap(([x, z]) => box(x, 0, z, 0.04, 0.44, 0.04, c.timberDark)),
  ...[-0.27, -0.09, 0.09, 0.27].flatMap((x, i) => box(x, 0.44, 0, 0.18, 0.04, 0.62, i % 2 === 0 ? c.cream : c.refuse)),
  ...box(0, 0, 0.1, 0.6, 0.2, 0.24, c.timber), ...box(-0.15, 0.2, 0.1, 0.16, 0.08, 0.14, c.crop), ...box(0.12, 0.2, 0.1, 0.16, 0.08, 0.14, c.stone),
];

/** A timber shop with a dark roof, a block and a pile of wood. */
const workshop = (): Face[] => [
  ...box(-0.1, 0, -0.08, 0.6, 0.34, 0.46, c.timber), ...gable(-0.1, 0.34, -0.08, 0.7, 0.24, 0.56, c.timberDark),
  ...box(0.34, 0, 0.22, 0.16, 0.14, 0.12, c.boulder),
  // Three logs: two side by side and one on top.
  ...([[0, 0.32], [0, 0.4], [0.07, 0.36]] as const).flatMap(([y, z]) => box(-0.1, y, z, 0.5, 0.07, 0.07, c.timber)),
];

/** A whitewashed house of care with a slate roof and a red cross on a cream cloth. */
const clinic = (): Face[] => [
  ...box(0, 0, 0, 0.72, 0.38, 0.52, c.cream), ...gable(0, 0.38, 0, 0.82, 0.3, 0.64, c.hallRoof),
  ...box(-0.16, 0, 0.265, 0.14, 0.25, 0.02, c.timberDark), ...box(0.16, 0.14, 0.265, 0.2, 0.2, 0.02, c.wall),
  ...box(0.16, 0.19, 0.276, 0.04, 0.1, 0.01, c.refuse), ...box(0.16, 0.22, 0.276, 0.1, 0.04, 0.01, c.refuse),
];

export const models: Readonly<Record<BuildingType, () => Face[]>> = {
  house, hall, farm: () => farmBed(false), well, lumberCamp, quarry, dock, granary, market, school, workshop, clinic,
};

export const tree = (): Face[] => [
  ...drum(0, 0, 0, 6, 0.05, 0.05, 0.14, c.trunk), ...drum(0, 0.12, 0, 7, 0.23, 0, 0.34, c.tree), ...drum(0, 0.3, 0, 7, 0.17, 0, 0.3, c.tree),
];

// Phase 5 Task 5, approved as it stands in Phase 9 Task 10 (not on the style sheet): the fish stock's cues beside a dock.
export const fishShadow = (): Face[] => [...drum(0, 0, 0, 6, 0.16, 0.16, 0.02, c.fishShadow, 0.5)];
export const gull = (): Face[] => [
  ...box(-0.05, 0, -0.04, 0.1, 0.06, 0.08, c.gull), ...box(-0.2, 0.04, -0.02, 0.4, 0.015, 0.06, c.gullWing),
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

/** Phase 9 Task 3: an earlier settlement's building, fallen to low broken walls of grey stone. */
export const ruin = (): Face[] => [
  ...box(-0.18, 0, -0.32, 0.56, 0.2, 0.08, c.stone), ...box(-0.42, 0, 0, 0.08, 0.13, 0.5, c.boulder),
  ...box(0.3, 0, 0.12, 0.08, 0.09, 0.4, c.stone), ...box(0.05, 0, 0.34, 0.3, 0.06, 0.08, c.boulder),
];

// 1.2 Task 7 (GDD section 06, "State you can see"): the cues, each a piece of its own placed by cues.ts.

/** A hoe and a rake leaning on a fence, drawn as steps so they slant without a rotated box. */
export const tools = (): Face[] => [
  ...[0, 1, 2, 3].flatMap((i) => box(-0.04 + i * 0.02, i * 0.07, -i * 0.012, 0.025, 0.08, 0.025, c.timber)),
  ...box(0.03, 0.27, -0.05, 0.08, 0.03, 0.03, c.boulder),
  ...[0, 1, 2, 3].flatMap((i) => box(0.08 + i * 0.02, i * 0.07, -i * 0.012, 0.025, 0.08, 0.025, c.timberDark)),
  ...box(0.15, 0.27, -0.05, 0.12, 0.025, 0.03, c.timberDark),
];
/** A sack of food at a store's door. */
export const sack = (): Face[] => [...drum(0, 0, 0, 6, 0.085, 0.06, 0.16, c.sack)];
/** An empty crate: open, so its dark inside shows. */
export const crate = (): Face[] => [...box(0, 0, 0, 0.15, 0.11, 0.15, c.timber), ...box(0, 0.11, 0, 0.12, 0.006, 0.12, c.timberDark)];
/** Smoke over a chimney: two puffs, drifting off to one side. */
export const smoke = (): Face[] => [...drum(0, 0, 0, 6, 0.06, 0.07, 0.08, c.smoke), ...drum(0.05, 0.1, 0.02, 6, 0.07, 0.05, 0.08, c.smoke)];
/** 1.2 Task 8: a ripple on the sea, a thin pale ring lying on the water. */
export const ripple = (): Face[] => {
  const [outer, inner] = [ring(0, 0, 0, 12, 0.22), ring(0, 0, 0, 12, 0.18)];
  return outer.map((p, i) => ground([p, inner[i] ?? p, inner[(i + 1) % 12] ?? p, outer[(i + 1) % 12] ?? p], c.shelf));
};

import type { Axial, StartFacility } from '@civilarium/contracts';

/** A hand-made island. Each string is one row of cells from r = -5 to 5, west to east. */
export interface IslandLayout {
  /** G grass, H hills, F forest, R rock. */
  readonly terrain: readonly string[];
  /** Soil quality in hundreds, 0 to 9. */
  readonly soil: readonly string[];
  /** x marks the far bank; the river runs between marked and unmarked cells. */
  readonly farBank: readonly string[];
  readonly sites: readonly (Axial & { readonly facility: StartFacility })[];
  readonly paths: readonly (readonly [Axial, Axial])[];
}

const hall = { q: 0, r: 0 };
const westHouse = { q: -1, r: 0 };
const northHouse = { q: 0, r: -1 };
const eastHouse = { q: 1, r: -1 };
const southHouse = { q: -1, r: 1 };
const farm = { q: 1, r: 0 };
const well = { q: 0, r: 1 };
const lumberCamp = { q: -2, r: 0 };

/**
 * The guided opening (GDD section 02): forest to the west, stone to the south-east, a free southern coast,
 * and a river across the north. The founding farm is off the river, so it yields exactly 24.
 */
export const aurelLayout: IslandLayout = {
  terrain: [
    'GFFGGF',
    'FFGGHGG',
    'GGGHRHGG',
    'GGFGGGGGG',
    'GFFGGGGHGG',
    'GGFGGGGGHHG',
    'GGGGGGGHRG',
    'GFGGGGHRR',
    'FFGGGGHG',
    'FGGGGGG',
    'GGGGGG',
  ],
  soil: [
    '433544',
    '4456344',
    '45531345',
    '456667765',
    '4555666455',
    '34555666334',
    '4456677315',
    '445677311',
    '44567734',
    '3456654',
    '344543',
  ],
  farBank: [
    'xxxxxx',
    'xxxxxxx',
    'xxxxxxxx',
    '......xxx',
    '..........',
    '...........',
    '..........',
    '.........',
    '........',
    '.......',
    '......',
  ],
  sites: [
    { facility: 'hall', ...hall },
    { facility: 'house', ...westHouse },
    { facility: 'house', ...northHouse },
    { facility: 'house', ...eastHouse },
    { facility: 'house', ...southHouse },
    { facility: 'farm', ...farm },
    { facility: 'well', ...well },
    { facility: 'lumberCamp', ...lumberCamp },
  ],
  paths: [
    [hall, westHouse], [hall, northHouse], [hall, eastHouse], [hall, southHouse], [hall, farm], [hall, well],
    [westHouse, lumberCamp],
  ],
};

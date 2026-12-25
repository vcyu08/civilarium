import type { Building, WorldView } from '@civilarium/contracts';
import { jobsAt, stockReport } from '@civilarium/runtime/messages';
import { tileOf } from './layout.ts';
import { askew, standing } from './scenery.ts';
import type { Placement } from './scenery.ts';
import { amount, plural } from './words.ts';

// 1.2 Task 7 (GDD section 06, "State you can see"): what the diorama shows of the village's health, and the same in
// words for the inspector, from one reading of the world so the two never disagree.

/** Fewer days of food than this is low: the top strip marks it, and empty crates stand by the stores. */
export const LOW_DAYS = 5;
/** Sacks at the hall and at each granary when the stores are full. */
export const SACKS = 4;

/** Short-handed: fewer workers than jobs ("idle or short-staffed farm"). */
const shortHanded = (b: Building): boolean => b.assignedIds.length < jobsAt(b.type);

/** A household short of staples: someone living in the house has food or water still owed to them. */
export function coldHomes(world: WorldView): Set<Building['id']> {
  const cold = new Set<Building['id']>();
  for (const c of world.citizens) {
    if (c.homeId !== null && (c.deficits.food > 0 || c.deficits.water > 0)) cold.add(c.homeId);
  }
  return cold;
}

const lived = (world: WorldView): Set<Building['id']> => new Set(world.citizens.flatMap((c) => (c.homeId === null ? [] : [c.homeId])));

/** Sacks in sight: a share of SACKS as full as the stores, at least one while any food is kept. */
export function sacksShown(world: WorldView): number {
  const { stored, capacity } = stockReport(world, 'food');
  if (stored <= 0 || capacity <= 0) return 0;
  return Math.min(SACKS, Math.ceil((SACKS * stored) / capacity));
}

export const foodLow = (world: WorldView): boolean => stockReport(world, 'food').daysStored < LOW_DAYS;

/** A spot beside a piece, given in the piece's own frame, so it turns with the piece. */
function beside(at: Placement, dx: number, dz: number, y = 0): Placement {
  const [cos, sin] = [Math.cos(at.turn), Math.sin(at.turn)];
  return { ...at, x: at.x + dx * cos - dz * sin, y: at.y + y, z: at.z + dx * sin + dz * cos };
}

/** Where sacks stand at each store's door, in its frame: the hall's door faces +z, as does the granary's. */
const SACK_SPOTS = [[-0.26, 0.5], [-0.12, 0.54], [0.14, 0.54], [0.28, 0.5]] as const;
const CRATE_SPOTS = [[0.48, 0.38], [-0.48, 0.38]] as const;

export interface StateCues {
  readonly tools: Placement[];
  readonly sacks: Placement[];
  readonly crates: Placement[];
  /** Over the chimney of each lived-in house whose household has eaten and drunk; a cold chimney has none. */
  readonly smoke: Placement[];
}

export function stateCues(world: WorldView): StateCues {
  const sacks = sacksShown(world);
  const low = foodLow(world);
  const cold = coldHomes(world);
  const homes = lived(world);
  const out: { tools: Placement[]; sacks: Placement[]; crates: Placement[]; smoke: Placement[] } = { tools: [], sacks: [], crates: [], smoke: [] };
  for (const b of [...world.buildings].sort((x, y) => x.id - y.id)) {
    const tile = tileOf(world, b.tileId);
    if (b.type === 'farm' && shortHanded(b)) out.tools.push(beside(standing(tile), 0.42, 0.6));
    if (b.type === 'hall' || b.type === 'granary') {
      const at = standing(tile, b.type === 'hall' ? 0 : askew(tile));
      for (const [dx, dz] of SACK_SPOTS.slice(0, sacks)) out.sacks.push(beside(at, dx, dz));
      if (low) for (const [dx, dz] of CRATE_SPOTS) out.crates.push(beside(at, dx, dz));
    }
    // The house's chimney stands at (-0.2, 0.12) and is 0.72 tall (models.ts).
    if (b.type === 'house' && homes.has(b.id) && !cold.has(b.id)) out.smoke.push(beside(standing(tile, askew(tile)), -0.2, 0.12, 0.8));
  }
  return out;
}

/** The inspector's words for what the diorama shows at a building (GDD: "Every visual state below also appears as text"). */
export function cueWords(world: WorldView, b: Building): string[] {
  if (b.type === 'farm' && shortHanded(b)) return ['Short-handed: tools lean on the fence'];
  if (b.type === 'hall' || b.type === 'granary') {
    const { stored, capacity } = stockReport(world, 'food');
    const sacks = sacksShown(world);
    return [
      `${plural(sacks, 'sack')} of food by the door, for ${amount(stored)} of ${amount(capacity)} food in store`,
      ...(foodLow(world) ? [`Food is low, under ${plural(LOW_DAYS, 'day')}: empty crates stand by the door`] : []),
    ];
  }
  if (b.type === 'house') {
    if (!lived(world).has(b.id)) return ['No one lives here: the chimney is cold'];
    return coldHomes(world).has(b.id)
      ? ['The chimney is cold: someone here is short of food or water']
      : ['Smoke from the chimney: everyone here has eaten and drunk'];
  }
  return [];
}

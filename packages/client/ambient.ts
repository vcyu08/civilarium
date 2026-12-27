import type { WorldView } from '@civilarium/contracts';
import { centerOf } from './layout.ts';
import type { Placement } from './scenery.ts';

// 1.2 Task 8 (decision 3): the only ambient motion, chimney smoke and ripples on the sea. Both are still under reduced
// motion: the smoke stays where cues.ts puts it, so the cold-chimney cue never depends on motion, and the ripples rest.

/** Seconds for a puff to rise and a ripple to spread. */
const SMOKE_SECONDS = 3;
const RIPPLE_SECONDS = 4;
/** How far a puff rises in one cycle, in map units. */
const SMOKE_RISE = 0.18;
/** At most this many ripples, so the sea stays calm and the draw budget is untouched. */
export const MOST_RIPPLES = 12;

/** Each chimney's own phase, so the village's smoke does not pulse together. */
const phaseOf = (p: Placement, i: number): number => (((p.tile ?? i) * 0.618) % 1);

/** Smoke rising and drifting from each chimney, and swelling as it goes; the resting smoke under reduced motion. */
export function smokeAt(rest: readonly Placement[], seconds: number, still: boolean): Placement[] {
  if (still) return [...rest];
  return rest.map((p, i) => {
    const t = (seconds / SMOKE_SECONDS + phaseOf(p, i)) % 1;
    // It thins as it rises (threejs-shaders: a per-instance attribute), from solid to a quarter.
    return { ...p, y: p.y + t * SMOKE_RISE, x: p.x + t * 0.06, size: 0.85 + t * 0.4, fade: 1 - t * 0.75 };
  });
}

/** Spots on the sea just off the coast, a fixed scattering of them, outward from the cells that face open water. */
export function rippleSites(world: WorldView): Placement[] {
  const sites: Placement[] = [];
  for (const tile of world.map.tiles) {
    if (sites.length >= MOST_RIPPLES) break;
    const open = tile.neighbors.findIndex((n) => n === null);
    if (open < 0 || tile.id % 3 !== 0) continue;
    const angle = (open * Math.PI) / 3;
    const { x, z } = centerOf(tile);
    sites.push({ x: x + Math.cos(angle) * 1.3, y: 0.004, z: z + Math.sin(angle) * 1.3, turn: 0, tile: tile.id });
  }
  return sites;
}

/** Each ripple spreads from small to wide, then starts again; under reduced motion each rests at its middle size. */
export function ripplesAt(sites: readonly Placement[], seconds: number, still: boolean): Placement[] {
  if (still) return sites.map((p) => ({ ...p, size: 1 }));
  return sites.map((p, i) => ({ ...p, size: 0.4 + (((seconds / RIPPLE_SECONDS) + phaseOf(p, i)) % 1) * 1.2 }));
}

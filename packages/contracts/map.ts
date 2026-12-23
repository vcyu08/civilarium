import type { TileId } from './ids.ts';

/** Coast is not a terrain: any cell touching the ocean is coastal, whatever grows on it. */
export type Terrain = 'grass' | 'hills' | 'forest' | 'rock';

/** Axial hex coordinates (TDD M05). */
export interface Axial {
  readonly q: number;
  readonly r: number;
}

/** A cell of the map. The forest, fish and stone stocks are kept by the ecology models, not here (Phase 5). */
export interface Tile extends Axial {
  readonly id: TileId;
  readonly terrain: Terrain;
  /** Height, soil and moisture run from 0 to 1000. */
  readonly height: number;
  readonly soil: number;
  readonly moisture: number;
  /** East, south-east, south-west, west, north-west, north-east; null is ocean. */
  readonly neighbors: readonly (TileId | null)[];
}

/** The edge between two neighboring cells, lower ID first. */
export type TilePair = readonly [TileId, TileId];

export type StartFacility = 'hall' | 'house' | 'farm' | 'well' | 'lumberCamp';

export interface StartSite {
  readonly facility: StartFacility;
  readonly tileId: TileId;
}

/** Attempt 0 is the seed itself; 1 to 16 are derived seeds. A fallback is reported, never silent (TDD M05). */
export type MapOrigin =
  | { readonly kind: 'aurel' }
  | { readonly kind: 'generated'; readonly attempt: number }
  | { readonly kind: 'fallback' };

export interface IslandMap {
  readonly seed: string;
  readonly origin: MapOrigin;
  /** Sorted by ID. */
  readonly tiles: readonly Tile[];
  /** Cell edges the river runs along. Crossing one needs a bridge. */
  readonly river: readonly TilePair[];
  readonly paths: readonly TilePair[];
  readonly sites: readonly StartSite[];
}

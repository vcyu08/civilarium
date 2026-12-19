import type { StartFacility, Tile, TilePair } from '@civilarium/contracts';

export const isOpen = (tile: Tile): boolean => tile.terrain === 'grass' || tile.terrain === 'hills';
export const isCoastal = (tile: Tile): boolean => tile.neighbors.includes(null);
export const isFertile = (tile: Tile): boolean => tile.terrain === 'grass' && tile.soil >= 500;
export const touches = (tiles: readonly Tile[], tile: Tile, terrain: Tile['terrain']): boolean =>
  tile.neighbors.some((n) => n !== null && tiles[n - 1]?.terrain === terrain);

/** Terrain rules for the starting facilities (GDD section 03). */
export function siteRules(tiles: readonly Tile[], river: readonly TilePair[]): Readonly<Record<StartFacility, (tile: Tile) => boolean>> {
  const riverside = new Set(river.flat());
  return {
    hall: isOpen,
    // "Dry grass" is read as grass away from the river.
    house: (t) => t.terrain === 'hills' || (t.terrain === 'grass' && !riverside.has(t.id)),
    // River frontage would add 25%; the founding farm must be neutral to yield exactly 24 (TDD section 05).
    farm: (t) => t.terrain === 'grass' && !riverside.has(t.id),
    well: (t) => isOpen(t) && !isCoastal(t),
    lumberCamp: (t) => isOpen(t) && touches(tiles, t, 'forest'),
  };
}

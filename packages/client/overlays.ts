import type { TileId, WorldView } from '@civilarium/contracts';
import { isCoastal, stockLevel, stockReport, STOCKS, vacancies } from '@civilarium/runtime/messages';
import type { Mode } from './mode.ts';

// Phase 7 Task 9 (decision 8; GDD section 06: "Opening a panel switches the map to its overlay, so no overlay hides
// behind a hotkey: the food ledger tints farms by output, the job board outlines vacancies and the water panel shows
// coverage"), plus the Laboratory's stocks. Each overlay is read from what its panel says in words, and carries the
// sentence the panel shows beside it, so the map never says anything the text does not.

/** A level in thousandths of the overlay's own scale. */
export interface OverlayCell { readonly tileId: TileId; readonly level: number }
export interface Overlay {
  /** Tint shades a disc on each cell, darker for more; ring draws an inner ring. */
  readonly kind: 'tint' | 'ring';
  readonly cells: readonly OverlayCell[];
  readonly legend: string;
}

const share = (part: number, whole: number): number => (whole <= 0 ? 0 : Math.round((part * 1000) / whole));

export function foodOverlay(world: WorldView): Overlay {
  const report = stockReport(world, 'food');
  const made = report.lastDay?.made ?? [];
  const most = Math.max(0, ...made.map((m) => m.quantity));
  const tileOf = new Map(world.buildings.map((b) => [b.id, b.tileId]));
  return {
    kind: 'tint',
    cells: made.flatMap((m) => { const tileId = tileOf.get(m.building); return tileId === undefined ? [] : [{ tileId, level: share(m.quantity, most) }]; }),
    legend: report.lastDay ? `On the map, each food maker is shaded by what it made on day ${report.lastDay.day}: the darker, the more.` : 'On the map, food makers are shaded once a day has closed.',
  };
}

export function jobsOverlay(world: WorldView): Overlay {
  const tiles = [...new Set(vacancies(world).filter((v) => v.open > 0).map((v) => v.building.tileId))].sort((a, b) => a - b);
  return { kind: 'ring', cells: tiles.map((tileId) => ({ tileId, level: 1000 })), legend: 'On the map, buildings with an open place are ringed.' };
}

export function waterOverlay(world: WorldView): Overlay {
  const homes = new Map<number, { people: number; watered: number }>();
  for (const c of world.citizens) {
    if (c.status !== 'living' || c.homeId === null) continue;
    const home = homes.get(c.homeId) ?? { people: 0, watered: 0 };
    homes.set(c.homeId, { people: home.people + 1, watered: home.watered + (c.deficits.water === 0 ? 1 : 0) });
  }
  const tileOf = new Map(world.buildings.map((b) => [b.id as number, b.tileId]));
  return {
    kind: 'tint',
    cells: [...homes].sort(([a], [b]) => a - b).flatMap(([id, home]) => {
      const tileId = tileOf.get(id);
      return tileId === undefined ? [] : [{ tileId, level: share(home.watered, home.people) }];
    }),
    legend: 'On the map, each home is shaded by the share of its people with no water owed: the darker, the more.',
  };
}

export function labOverlay(world: WorldView): Overlay {
  const forest = share(stockLevel(world, 'forest'), STOCKS.forest.capacity);
  const fish = share(stockLevel(world, 'fish'), STOCKS.fish.capacity);
  return {
    kind: 'tint',
    cells: world.map.tiles.flatMap((tile) => (isCoastal(tile) ? [{ tileId: tile.id, level: fish }] : tile.terrain === 'forest' ? [{ tileId: tile.id, level: forest }] : [])),
    legend: 'On the map, forest cells are shaded by the forest stock and coastal cells by the fish stock, each against what its habitat can hold: the darker, the fuller.',
  };
}

/** The overlay that goes with what is open. Only panels have one, so none hides behind a hotkey. */
export function overlayFor(kind: Mode['kind'], world: WorldView): Overlay | null {
  switch (kind) {
    case 'food': return foodOverlay(world);
    case 'jobs': return jobsOverlay(world);
    case 'water': return waterOverlay(world);
    case 'laboratory': return labOverlay(world);
    default: return null;
  }
}

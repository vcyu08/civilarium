import { SEAM } from '@civilarium/content';
import { milliunits } from '@civilarium/contracts';
import type { Building, BuildingId, Milliunits, StoreAccount, TileId, Transfer, World, WorldView } from '@civilarium/contracts';
import { balance, openStore, post } from './ledger.ts';

// Phase 3 decision 3: each rock cell holds a finite seam of stone, kept as a store so the ledger records every stone
// taken and none can be taken twice. A quarry's M02 resource ratio R/R₀ is the share left in its neighbours' seams.

export const seamAccount = (tile: TileId): StoreAccount => `store:seam:${tile}`;

/** The rock cells beside a building, in ID order. */
export function seamCells(world: WorldView, building: Building): TileId[] {
  const tile = world.map.tiles[building.tileId - 1];
  const rock = (id: TileId | null): id is TileId => id !== null && world.map.tiles[id - 1]?.terrain === 'rock';
  return (tile?.neighbors ?? []).filter(rock).sort((a, b) => a - b);
}

/** Stone left and the seams' first size. A seam not yet opened counts as whole. */
export function seamLeft(world: WorldView, buildingId: BuildingId): { left: Milliunits; total: Milliunits } {
  const building = world.buildings.find((b) => b.id === buildingId);
  const cells = building ? seamCells(world, building) : [];
  const left = cells.reduce((sum, cell) => sum + (world.accounts[seamAccount(cell)] ? balance(world, seamAccount(cell), 'stone') : SEAM.perRockCell), 0);
  return { left: milliunits(left), total: milliunits(cells.length * SEAM.perRockCell) };
}

/** Opens the seams beside a building the first time it works them, from outside the island's stores. */
export function openSeams(world: World, building: Building): void {
  const fresh = seamCells(world, building).filter((cell) => !world.accounts[seamAccount(cell)]);
  if (fresh.length === 0) return;
  for (const cell of fresh) openStore(world, seamAccount(cell));
  post(world, {
    causeId: `seam:${building.id}`,
    transfers: fresh.map((cell) => ({ source: 'external:geology', destination: seamAccount(cell), commodity: 'stone', quantity: SEAM.perRockCell })),
  });
}

/** Takes `quantity` from the seams in cell order, to `destination`. */
export function fromSeams(world: WorldView, building: Building, quantity: number, destination: StoreAccount): Transfer[] {
  let owed = quantity;
  return seamCells(world, building).flatMap((cell): Transfer[] => {
    const take = Math.min(owed, balance(world, seamAccount(cell), 'stone'));
    owed -= take;
    return take > 0 ? [{ source: seamAccount(cell), destination, commodity: 'stone', quantity: milliunits(take) }] : [];
  });
}

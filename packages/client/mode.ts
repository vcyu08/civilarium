import type { BuildableType, CitizenId, TileId, WorldView } from '@civilarium/contracts';
import { judge } from '@civilarium/runtime/messages';
import type { CommandContent, Judgement } from '@civilarium/runtime/messages';
import { pairKey, tileOf } from './layout.ts';

/** What the player is doing, which decides what a tap on the map means. */
export type Mode =
  | { readonly kind: 'look'; readonly tile: TileId | null }
  | { readonly kind: 'food' }
  | { readonly kind: 'water' }
  | { readonly kind: 'saves' }
  | { readonly kind: 'jobs' }
  | { readonly kind: 'research' }
  | { readonly kind: 'budget' }
  | { readonly kind: 'chronicle' }
  | { readonly kind: 'laboratory' }
  | { readonly kind: 'rival' }
  | { readonly kind: 'campaign' }
  | { readonly kind: 'settings' }
  | { readonly kind: 'citizen'; readonly citizen: CitizenId; readonly tile: TileId | null }
  | { readonly kind: 'building'; readonly type: BuildableType; readonly tile: TileId | null }
  | { readonly kind: 'path'; readonly from: TileId | null; readonly to: TileId | null };

export const LOOKING: Mode = { kind: 'look', tile: null };

export function tapTile(world: WorldView, mode: Mode, tile: TileId | null): Mode {
  // While placing, a tap on the sea is a miss and keeps the choice. Closing the panel is how to cancel.
  if (tile === null) return mode.kind === 'look' ? LOOKING : mode;
  switch (mode.kind) {
    case 'look':
    case 'food':
    case 'water':
    case 'saves':
    case 'jobs':
    case 'research':
    case 'budget':
    case 'chronicle':
    case 'laboratory':
    case 'rival':
    case 'campaign':
    case 'settings':
    case 'citizen': return { kind: 'look', tile };
    case 'building': return { ...mode, tile };
    case 'path':
      if (tile === mode.from) return { kind: 'path', from: null, to: null };
      if (mode.from !== null && tileOf(world, mode.from).neighbors.includes(tile)) return { ...mode, to: tile };
      return { kind: 'path', from: tile, to: null };
  }
}

/** The command this choice would send, carrying the revision the player has seen. Null until the choice is complete. */
export function draftOf(world: WorldView, mode: Mode): CommandContent | null {
  if (mode.kind === 'building' && mode.tile !== null) {
    return { type: 'PlaceBuilding', recipe: mode.type, tileId: mode.tile, tileRevision: world.tileRevisions[mode.tile - 1] ?? 0 };
  }
  if (mode.kind === 'path' && mode.from !== null && mode.to !== null) {
    const edge = [mode.from, mode.to] as const;
    return { type: 'PlacePath', edge, edgeRevision: world.edgeRevisions[pairKey(edge)] ?? 0 };
  }
  return null;
}

export const judgeDraft = (world: WorldView, draft: CommandContent): Judgement =>
  judge(world, { ...draft, seq: world.lastSequence + 1, tick: world.tick });

/** Where to go once the work is queued. A path carries on, because one edge is rarely enough. */
export function afterBuilding(mode: Mode): Mode {
  if (mode.kind === 'building') return { kind: 'look', tile: mode.tile };
  if (mode.kind === 'path') return { kind: 'path', from: mode.to, to: null };
  return mode;
}

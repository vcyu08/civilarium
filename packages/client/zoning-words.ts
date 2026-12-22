import type { TileId, WorldView } from '@civilarium/contracts';
import { buildOptions } from '@civilarium/runtime/messages';
import { costText } from './build-tray.tsx';

// Phase 8 Task 8 (decision 9; TDD M06, prototype form): zoning, and the houses zoned land proposes, in words.

export interface Zoning {
  readonly zoned: boolean;
  readonly proposal: { readonly id: number; readonly line: string } | null;
  readonly note: string;
}

const NOTE = 'Zoned land may propose a house at a month close. You decide whether to build it.';

export function proposalLine(world: WorldView, proposalId: number): string {
  const proposal = world.development?.proposals.find((p) => p.id === proposalId);
  const house = buildOptions(world).find((o) => o.type === 'house');
  if (!proposal || !house) return '';
  return `Settlers propose a house here (a ${Math.round(proposal.chance / 10)}% chance this month). It costs ${costText(house)} from the hall. It lapses if you clear the zoning.`;
}

/** Null where zoning does not apply: an island game, or a cell with a building or a project on it. */
export function zoningOf(world: WorldView, tileId: TileId): Zoning | null {
  const development = world.development;
  if (!development) return null;
  if ([...world.buildings, ...world.queue].some((b) => 'tileId' in b && b.tileId === tileId)) return null;
  const proposal = development.proposals.find((p) => p.tileId === tileId);
  return {
    zoned: development.zoned.includes(tileId),
    proposal: proposal ? { id: proposal.id, line: proposalLine(world, proposal.id) } : null,
    note: NOTE,
  };
}

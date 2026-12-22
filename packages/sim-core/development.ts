import { allocateId, tick as asTick } from '@civilarium/contracts';
import type { AnswerDevelopment, CommandRefusal, DevelopmentDraw, EventId, PlaceBuilding, TileId, World, WorldView, ZoneCell } from '@civilarium/contracts';
import { HALL } from './accounts.ts';
import type { Plan } from './clock.ts';
import { rollingCoverage } from './distribution.ts';
import { balance } from './ledger.ts';
import { planPlacement } from './projects.ts';
import { drawKey, randomFraction, streams } from './random.ts';

// Phase 8 Task 8 (decision 9; TDD M06, prototype form, in a rival game only): "Read a frozen land array monthly … For
// each vacant zoned cell let n be its developed neighbor count and h normalized unmet housing. Eligible cells require
// path access, water, pollution below 0.4 and permission. p(develop) = clamp(0.08n + 0.30h − 0.15, 0, 0.6). A
// successful draw produces a funded construction proposal. During the prototype the player confirms it … Resolve
// competing proposals by score then ID. Never create buildings without paying."
//
// Readings (decision 9): permission is zoning; there is no pollution yet, so it counts as 0; water is the village's
// 30-day water coverage at 100% or more; path access, terrain and cost are a house placement's own; h is the share of
// residents without a bed; a proposal is funded when the hall holds the house's materials; one proposal a month, and
// none while one waits.

/** p in thousandths, from n developed neighbors and h in thousandths. */
export const developChance = (n: number, h: number): number => Math.max(0, Math.min(600, 80 * n + Math.floor((300 * h) / 1000) - 150));

const houseAt = (world: WorldView, tileId: TileId): PlaceBuilding => ({
  type: 'PlaceBuilding', seq: world.lastSequence + 1, tick: world.tick, tileId, tileRevision: world.tileRevisions[tileId - 1] ?? 0, recipe: 'house',
});

/** Every zoned cell's chance this month, from the land as it stands, and whether its draw comes up. */
export function developmentDraws(world: WorldView): DevelopmentDraw[] {
  const development = world.development;
  if (!development) return [];
  // The frozen copy: who has a building, and who lacks a bed, before anything this month writes.
  const developed = new Set<number>(world.buildings.map((b) => b.tileId));
  const living = world.citizens.filter((c) => c.status === 'living');
  const h = living.length === 0 ? 0 : Math.min(1000, Math.floor((living.filter((c) => c.homeId === null).length * 1000) / living.length));
  const watered = rollingCoverage(world, 'water') >= 1000;
  const key = drawKey(world);
  return [...development.zoned].sort((a, b) => a - b).map((tileId) => {
    const plan = planPlacement(world, houseAt(world, tileId));
    const funded = plan.ok && plan.transfers.every((t) => t.source !== HALL || balance(world, HALL, t.commodity) >= t.quantity);
    const tile = world.map.tiles[tileId - 1];
    const n = tile ? tile.neighbors.filter((id) => id !== null && developed.has(id)).length : 0;
    const chance = watered && funded ? developChance(n, h) : 0;
    return { tileId, chance, drawn: chance > 0 && randomFraction(key, streams.development, world.tick, tileId, 0) * 1000 < chance };
  });
}

/** Month close: at most one new proposal, the best drawn cell by chance and then ID, and none while one waits. */
export function proposeDevelopment(world: World): void {
  const development = world.development;
  if (!development) return;
  const draws = developmentDraws(world);
  development.lastDraws = draws;
  if (development.proposals.length > 0) return;
  const [best] = draws.filter((d) => d.drawn).sort((a, b) => b.chance - a.chance || a.tileId - b.tileId);
  if (!best) return;
  const { id, cursor } = allocateId<EventId>(world.nextId);
  world.nextId = cursor;
  development.proposals = [{ id, tileId: best.tileId, chance: best.chance, tick: asTick(world.tick) }];
}

export function planZone(world: WorldView, { seq, tileId, tileRevision, zoned }: ZoneCell): Plan<CommandRefusal> {
  if (!world.development) return { ok: false, reason: 'no-development' };
  if (!world.map.tiles[tileId - 1]) return { ok: false, reason: 'unknown-tile' };
  if (world.tileRevisions[tileId - 1] !== tileRevision) return { ok: false, reason: 'stale-tile' };
  if (zoned && [...world.buildings, ...world.queue].some((b) => 'tileId' in b && b.tileId === tileId)) return { ok: false, reason: 'occupied' };
  return {
    ok: true, causeId: `command:${seq}`, transfers: [],
    commit: (next) => {
      const development = next.development;
      if (!development) return undefined;
      const others = development.zoned.filter((id) => id !== tileId);
      development.zoned = (zoned ? [...others, tileId] : others).sort((a, b) => a - b);
      if (!zoned) development.proposals = development.proposals.filter((p) => p.tileId !== tileId);
      return undefined;
    },
  };
}

/** Confirming is a house placement on the proposed cell, paid for as any house is; declining drops the proposal. */
export function planDevelopmentAnswer(world: WorldView, { seq, proposalId, accept }: AnswerDevelopment): Plan<CommandRefusal> {
  const proposal = world.development?.proposals.find((p) => p.id === proposalId);
  if (!proposal) return { ok: false, reason: 'unknown-proposal' };
  const drop = (next: World) => { if (next.development) next.development.proposals = next.development.proposals.filter((p) => p.id !== proposalId); };
  if (!accept) return { ok: true, causeId: `command:${seq}`, transfers: [], commit: (next) => { drop(next); return undefined; } };
  const plan = planPlacement(world, { ...houseAt(world, proposal.tileId), seq });
  if (!plan.ok) return plan;
  return { ...plan, commit: (next) => { drop(next); return plan.commit?.(next); } };
}

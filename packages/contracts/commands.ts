import type { EventId } from './events.ts';
import type { BuildingId, HouseholdId, ProjectId, TileId } from './ids.ts';
import type { Centicoins, Milliunits } from './units.ts';
import type { ResearchId } from './research.ts';
import type { Commodity } from './ledger.ts';
import type { TilePair } from './map.ts';
import type { Tick } from './time.ts';
import type { BuildableType, WaterChoice } from './world.ts';

/** Commands are numbered by the client. */
export interface Sequenced {
  readonly seq: number;
}

/** Each command also carries its target's revision as the client saw it, and is refused if that has changed. */
interface Targeted extends Sequenced {
  /** The tick the client saw. Advisory: the worker applies the command at its own next boundary and logs that. */
  readonly tick: Tick;
}

/** TDD section 02. */
export interface PlaceBuilding extends Targeted {
  readonly type: 'PlaceBuilding';
  readonly tileId: TileId;
  readonly tileRevision: number;
  readonly recipe: BuildableType;
}

/** Builds a path along one edge, or a bridge if the river runs along it. The ends may come in either order. */
export interface PlacePath extends Targeted {
  readonly type: 'PlacePath';
  readonly edge: TilePair;
  readonly edgeRevision: number;
}

/** Takes a project off the queue. `targetRevision` is that of the project's tile or edge. */
export interface CancelProject extends Targeted {
  readonly type: 'CancelProject';
  readonly queueId: ProjectId;
  readonly targetRevision: number;
}

/** Moves a queued project to just ahead of another, or to the end when `before` is null. */
export interface MoveProject extends Targeted {
  readonly type: 'MoveProject';
  readonly queueId: ProjectId;
  readonly targetRevision: number;
  readonly before: ProjectId | null;
}

/**
 * Phase 2 decision 9: how many of a building's places the village offers, from none to all of them. Workers beyond
 * the new number leave, the latest hired first; a citizen is never made to take a job. `tileRevision` is that of the
 * building's tile.
 */
export interface SetPlaces extends Targeted {
  readonly type: 'SetPlaces';
  readonly buildingId: BuildingId;
  readonly tileRevision: number;
  readonly places: number;
}

/** Phase 3 decision 11: the one project research works on, or none. Points stay with each project. */
export interface SetResearch extends Targeted {
  readonly type: 'SetResearch';
  readonly project: ResearchId | null;
}

/** GDD section 04's eight controls, each applied at the next dawn. Immigration is 1 open, 0 closed. */
export type PolicyName =
  | 'foodReserve' | 'ration' | 'forestFloor' | 'immigration' | 'tuitionGrant' | 'marketFee' | 'incomeTax' | 'extractionPermits';

export interface SetPolicy extends Targeted {
  readonly type: 'SetPolicy';
  readonly policy: PolicyName;
  readonly value: number;
}

/** Phase 3 decision 4: one household sells staples to another through the market, for a total price and a 5% fee. */
export interface SellGoods extends Targeted {
  readonly type: 'SellGoods';
  readonly sellerId: HouseholdId;
  readonly buyerId: HouseholdId;
  readonly commodity: 'food' | 'water';
  readonly quantity: Milliunits;
  readonly price: Centicoins;
}

/** Phase 4 decision 7: the player accepts or declines a fired event's proposed effect. */
export interface AnswerEvent extends Targeted {
  readonly type: 'AnswerEvent';
  readonly proposalId: EventId;
  readonly accept: boolean;
}

/** Phase 4 decision 9: pull down a standing building for a quarter of its materials. The hall is protected. */
export interface Demolish extends Targeted {
  readonly type: 'Demolish';
  readonly buildingId: BuildingId;
  readonly tileRevision: number;
}

/** Phase 8 decision 4: your choice for the next annual water review, in a rival game. It stands until changed. */
export interface SetWaterChoice extends Targeted {
  readonly type: 'SetWaterChoice';
  readonly choice: WaterChoice;
}

/** Phase 8 decision 9: marks a vacant cell as zoned for houses, or clears it. */
export interface ZoneCell extends Targeted {
  readonly type: 'ZoneCell';
  readonly tileId: TileId;
  readonly tileRevision: number;
  readonly zoned: boolean;
}

/** Phase 8 decision 9: builds a proposed house, paying for it as any house is paid for, or declines it. */
export interface AnswerDevelopment extends Targeted {
  readonly type: 'AnswerDevelopment';
  readonly proposalId: number;
  readonly accept: boolean;
}

export type Command =
  | PlaceBuilding | PlacePath | CancelProject | MoveProject | SetPlaces | SetResearch | SetPolicy | SellGoods | AnswerEvent | Demolish
  | SetWaterChoice | ZoneCell | AnswerDevelopment;

export type CommandRefusal =
  | 'unknown-recipe' | 'needs-technology' | 'unknown-tile' | 'stale-tile' | 'occupied' | 'wrong-terrain' | 'no-path-access'
  | 'unknown-edge' | 'stale-edge' | 'path-exists'
  | 'unknown-project' | 'already-started'
  | 'unknown-building' | 'too-many-places'
  | 'unknown-research' | 'already-discovered' | 'era-locked' | 'needs-prerequisite'
  | 'unknown-policy' | 'bad-policy-value' | 'unknown-household' | 'no-market' | 'bad-order'
  /** Phase 4 decision 1: a grant may not promise more than the treasury holds. */
  | 'over-commitment'
  /** Phase 4 decision 7: no such proposal is waiting, or its effect cannot happen now. */
  | 'unknown-proposal' | 'cannot-accept'
  /** GDD section 03: the town hall cannot be demolished. */
  | 'protected'
  /** Phase 8: a water choice in a game with no village upriver. */
  | 'no-rival'
  /** Phase 8 decision 9: zoning outside a rival game. */
  | 'no-development';

/** A command with the tick it was actually applied at. Replay uses this tick and never the client's. */
export interface LoggedCommand<C extends Sequenced> {
  readonly tick: Tick;
  readonly command: C;
}

/** Why a command was refused. The engine adds its own reasons to those of the rules. */
export type CommandOutcome<Reason extends string = string> =
  /** `queueId` is there when the command added a project. */
  | { readonly ok: true; readonly queueId?: ProjectId }
  | { readonly ok: false; readonly reason: Reason | 'stale-sequence' | `insufficient-${Commodity}` };

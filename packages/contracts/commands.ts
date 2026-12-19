import type { ProjectId, TileId } from './ids.ts';
import type { Commodity } from './ledger.ts';
import type { Tick } from './time.ts';
import type { BuildableType } from './world.ts';

/** Commands are numbered by the client. */
export interface Sequenced {
  readonly seq: number;
}

interface Targeted extends Sequenced {
  /** The tick the client saw. Advisory: the worker applies the command at its own next boundary and logs that. */
  readonly tick: Tick;
  /** The target tile's revision as the client saw it. If the tile has changed since, the command is refused. */
  readonly tileRevision: number;
}

/** TDD section 02. */
export interface PlaceBuilding extends Targeted {
  readonly type: 'PlaceBuilding';
  readonly tileId: TileId;
  readonly recipe: BuildableType;
}

/** Takes a project off the queue. `tileRevision` is that of the project's tile. */
export interface CancelProject extends Targeted {
  readonly type: 'CancelProject';
  readonly queueId: ProjectId;
}

/** Moves a queued project to just ahead of another, or to the end when `before` is null. */
export interface MoveProject extends Targeted {
  readonly type: 'MoveProject';
  readonly queueId: ProjectId;
  readonly before: ProjectId | null;
}

export type Command = PlaceBuilding | CancelProject | MoveProject;

export type CommandRefusal =
  | 'unknown-recipe' | 'needs-technology' | 'unknown-tile' | 'stale-tile' | 'occupied' | 'wrong-terrain' | 'no-path-access'
  | 'unknown-project' | 'already-started';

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

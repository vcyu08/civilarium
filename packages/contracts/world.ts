import type { VictoryState } from './victories.ts';
import type { ExtraPlace, IslandEvent, Proposal } from './island-events.ts';
import type { LifeEvent } from './events.ts';
import type { Discovery, ResearchId } from './research.ts';
import type { BuildingId, CitizenId, EdgeId, IdCursor, ProjectId, TileId } from './ids.ts';
import type { Good, LedgerEntry, StoreAccount } from './ledger.ts';
import type { IslandMap, StartFacility, TilePair } from './map.ts';
import type { Citizen, Household } from './people.ts';
import type { Tick } from './time.ts';
import type { Centicoins, Milliunits } from './units.ts';

export type Balances = Record<Good | 'knowledge', Milliunits> & { coins: Centicoins };

/** The facilities of GDD section 03. Content holds their rules. */
export type BuildingType = StartFacility | 'quarry' | 'dock' | 'granary' | 'market' | 'school' | 'workshop' | 'clinic';
/** The hall is only ever a starting building. */
export type BuildableType = Exclude<BuildingType, 'hall'>;

export type EdgeMode = 'path' | 'bridge';

/**
 * A built edge (TDD section 02). PHASE-4: goods capacity and occupied slots (TDD M05, 60 units an edge a day) are in
 * no Phase 3 task; the Phase 4 plan asks where they belong.
 */
export interface Edge {
  readonly id: EdgeId;
  readonly endpoints: TilePair;
  readonly mode: EdgeMode;
  readonly costMinutes: number;
  /** Closed while this is set. It clears at the first dawn at or after this tick. */
  readonly disabledUntil: Tick | null;
}

/** One entry in the construction queue. A queued one has its materials reserved; an active one has used them. */
interface Work {
  readonly id: ProjectId;
  readonly state: 'queued' | 'active';
  /** Work left, in days of one crew member. */
  readonly crewDays: number;
}

export interface BuildingProject extends Work {
  readonly type: BuildableType;
  readonly tileId: TileId;
}

export interface EdgeProject extends Work {
  readonly type: EdgeMode;
  readonly edge: TilePair;
}

export type Project = BuildingProject | EdgeProject;

export interface Building {
  readonly id: BuildingId;
  readonly type: BuildingType;
  readonly tileId: TileId;
  /** The citizens who work here, sorted. At the hall these are the construction crew. */
  readonly assignedIds: readonly CitizenId[];
  /** The accumulator of TDD section 03: output too small to post yet, in billionths of a milliunit. */
  readonly remainder: number;
  /** Phase 2 decision 9: the places the village offers here. Absent means all of them. */
  readonly places?: number;
}

/** Need that stores could not meet, kept apart from the ledger because nothing moved (TDD section 03). */
export interface Shortage {
  readonly tick: Tick;
  readonly commodity: Good;
  readonly quantity: Milliunits;
}

/**
 * The authoritative state (TDD section 02). Only sim-core changes it, and only through the clock and ledger.
 */
export interface World {
  readonly schemaVersion: string;
  /** The branch this world belongs to: 'main' for a new game, and a fork's own ID after it (Phase 6 Task 1). */
  readonly branchId: string;
  /** The engine and balance tables this world runs on. */
  readonly rulesHash: string;
  readonly seed: string;
  /**
   * Phase 7 Task 1 (TDD M11): a forecast trial's own key for every draw, in place of `seed`. Only a trial's copy has
   * it; a world in play never does, so live hashes and saves are as they were.
   */
  readonly drawSeed?: string;
  /** Phase 8: present only in a rival game. Never set to undefined, which canonical hashing refuses. */
  rival?: Rival;
  /** Phase 8 decision 9: zoning and its proposals, present only in a rival game. */
  development?: Development;
  /** Phase 9 decision 1: a campaign's later settlement and its ruins. A first settlement is an island game, without it. */
  campaign?: CampaignState;
  readonly map: IslandMap;
  /** The next tick to run. Between ticks the world sits on this tick's boundary. */
  tick: Tick;
  nextId: IdCursor;
  /** Rises with every tick and every accepted or refused command, so a client can detect a missed change. */
  revision: number;
  /** The highest command sequence handled, so a resent command is recognized. */
  lastSequence: number;
  accounts: Record<StoreAccount, Balances>;
  ledger: LedgerEntry[];
  /** Sorted by ID. */
  buildings: Building[];
  /** Construction projects in the order the crew takes them. */
  queue: Project[];
  /**
   * TDD section 02's Tile.revision, by tile ID minus one. It is kept here because `map` is the island as generated
   * and never changes. It rises whenever what stands or is planned on the cell changes.
   */
  tileRevisions: number[];
  /** The same for edges, by "lower-higher" tile IDs. An edge nothing has touched is missing and counts as 0. */
  edgeRevisions: Record<string, number>;
  /** Built paths and bridges, sorted by ID. `map.paths` is only where they started. */
  edges: Edge[];
  /** Rises whenever an edge is added, closed or reopened (TDD section 02). */
  topologyVersion: number;
  /** Sorted by ID, the dead and departed included. */
  citizens: Citizen[];
  /** Sorted by ID. */
  households: Household[];
  shortages: Shortage[];
  /** Life events in the order they happened, which is also ID order. */
  events: LifeEvent[];
  /** The one project research works on, or none (GDD section 04). */
  research: ResearchId | null;
  /** Completed projects, oldest first. */
  discoveries: Discovery[];
  /** The policies in force (GDD section 05): days of food held back from sale, and the share of need eaten. */
  policy: Policy;
  /** Policy changes waiting for the next dawn. */
  pendingPolicy: Partial<Policy>;
  /** M03's posted food price, in ten-thousandths of a coin a unit, so small moves are kept. */
  foodPrice: number;
  /** The last day close's payroll: what the wage pool paid, the effective labor it was shared by, and the median wage. */
  payroll: Payroll;
  /** Phase 4 decision 5: trust in thousandths, and how many month closes in a row have left it below 0.35. */
  trust: number;
  lowTrustMonths: number;
  /** Phase 4 decision 7: proposals waiting for an answer, when each event last fired, and extra student places. */
  proposals: Proposal[];
  lastFired: Partial<Record<IslandEvent, Tick>>;
  extraPlaces: ExtraPlace[];
  /** Phase 4 decision 8: victory streaks, their last resets and the victory won. */
  victory: VictoryState;
  /** Phase 5 decision 2: what a building asked of a renewable stock and could not take, day by day. */
  harvestShortfalls: HarvestShortfall[];
  /** Phase 5 Task 6: the timed effects of events that have fired, expired at dawn (TDD section 03). */
  effects: TimedEffect[];
}

/** An event's effect while it lasts: a share of yield in thousandths, or a factor, on one building or all of a kind. */
export interface TimedEffect {
  readonly event: IslandEvent;
  readonly fromDay: number;
  readonly untilDay: number;
  readonly buildingId: BuildingId | null;
  readonly permille: number;
}

/** M10's renewable stocks (Phase 5 decision 1). The aquifer exists only in a rival game (Phase 8 decision 2). */
export type RenewableStock = 'fish' | 'forest' | 'aquifer';

/**
 * Phase 8 decisions 1 and 2: the village upriver, off the map, that shares the aquifer. Only a rival game has one, so an
 * island game's state and hash are as they were.
 */
/** M07: each side's choice at the annual water review (Phase 8 decision 3). */
export type WaterChoice = 'conserve' | 'extract';

/** One annual water review (Phase 8 decision 4): each side's choice, its M07 score and each side's trust after it. */
export interface WaterReview {
  readonly year: number;
  readonly mine: WaterChoice;
  readonly theirs: WaterChoice;
  /** Yours first. Strategy scores only; they never move water (TDD M07). */
  readonly scores: readonly [number, number];
  /** Your trust of the village upriver, and its of you, in thousandths (decision 8: reputation). */
  readonly trust: { readonly mine: number; readonly theirs: number };
}

/** TDD M12's eight genes, each in thousandths of [0, 1]. */
export type GeneName = 'research' | 'conservation' | 'trade' | 'cooperation' | 'farming' | 'automation' | 'services' | 'risk';
export type Genes = Readonly<Record<GeneName, number>>;

/**
 * Phase 8 decision 5: the village upriver as a small monthly model, TDD M10's state vector (trust is kept with the
 * reviews). Food, water and knowledge in milliunits, wealth in hundredths, happiness and environment in thousandths.
 */
export interface RivalState {
  readonly people: number;
  readonly food: number;
  readonly wealth: number;
  readonly knowledge: number;
  readonly happiness: number;
  /** The aquifer's share of its capacity, as it last saw it. */
  readonly environment: number;
  /** Water it has drawn this month so far. */
  readonly waterGot: number;
  readonly genes: Genes;
}

/** Phase 8 decision 9 (TDD M06): a house the land proposes on a zoned cell, waiting for your confirmation. */
export interface DevelopmentProposal { readonly id: number; readonly tileId: TileId; readonly chance: number; readonly tick: Tick }
/** One zoned cell's monthly draw: its chance in thousandths and whether it came up. */
export interface DevelopmentDraw { readonly tileId: TileId; readonly chance: number; readonly drawn: boolean }

/** TDD M06's prototype form, in a rival game only (decision 9's smaller reading). */
export interface Development {
  /** Sorted by ID. */
  zoned: TileId[];
  proposals: DevelopmentProposal[];
  /** The last month close's draws, in cell order. */
  lastDraws: DevelopmentDraw[];
}

/** One seed's run of a variant in the rival's search: its weighted score and its survival, in thousandths. */
export interface SeedRun { readonly score: number; readonly survival: number }

/** Phase 8 decision 6: one of the rival's five-yearly M12 searches, kept so the treaty details can show it. */
export interface RivalSearch {
  readonly year: number;
  /** Each variant's mean training score, in pool order. */
  readonly training: readonly number[];
  readonly winner: Genes;
  readonly heldOut: { readonly winner: readonly SeedRun[]; readonly incumbent: readonly SeedRun[] };
  readonly adopted: boolean;
}

/** Everything the rival may know of the world (Phase 8 decision 7). RV2 proves it reads nothing else. */
export interface PublicView {
  readonly day: number;
  readonly yourPopulation: number;
  /** Your published 30-day food and water coverage, in thousandths. */
  readonly yourFood: number;
  readonly yourWater: number;
  /** The aquifer's level in milliunits, and over its capacity in thousandths. */
  readonly aquifer: number;
  readonly aquiferShare: number;
  /** The island's weather for crops today, in thousandths: the dry season and a drought cut it. */
  readonly weather: number;
  readonly reviews: readonly WaterReview[];
  readonly trust: { readonly mine: number; readonly theirs: number };
}

/** One ten-year run of a genome on one seed in the rival's model (M12), before scoring. */
export interface SearchRun { readonly alive: number; readonly happiness: number; readonly ecology: number; readonly grown: number }

/**
 * Phase 8 Task 10 (TDD section 10, "Spread month-close work"): a search under way, its inputs frozen at the review.
 * Runs are taken a fixed number a tick, training first (genome-major, seed-minor), then the held-out runs (winner's
 * seeds, then the incumbent's).
 */
export interface PendingSearch {
  readonly at: Tick;
  readonly view: PublicView;
  readonly start: RivalState;
  readonly pool: readonly Genes[];
  /** How many of the search's own draws the first spread took, so breeding continues the same stream. */
  readonly drawn: number;
  readonly training: readonly SearchRun[];
  readonly heldOut: readonly SearchRun[];
}

export interface Rival {
  /** Its daily ask of the aquifer: its people's need, set by the model each month. */
  waterRequest: Milliunits;
  state: RivalState;
  /** The 16 genomes its next search scores; empty until the first. */
  pool: Genes[];
  searches: RivalSearch[];
  /** The search under way, or null. */
  pending: PendingSearch | null;
  /** Your choice for the next review. It stands until changed. */
  choice: WaterChoice;
  /** The choices the last review settled, which govern this year's draws. */
  inForce: { readonly mine: WaterChoice; readonly theirs: WaterChoice };
  reviews: WaterReview[];
  /** Each side's trust of the other now, in thousandths. */
  trust: { readonly mine: number; readonly theirs: number };
}

export interface HarvestShortfall {
  readonly tick: Tick;
  readonly buildingId: BuildingId;
  readonly stock: RenewableStock;
  readonly quantity: Milliunits;
}

export interface Payroll {
  readonly receipts: number;
  readonly labor: number;
  readonly median: number;
}

/** The policy fields in a fixed order, so a policy fact can name one by number (Phase 4 decision 10). */
export const POLICY_KEYS = [
  'foodReserveDays', 'rationPercent', 'immigration', 'tuitionGrant', 'marketFeePercent', 'incomeTaxPercent', 'forestFloorPercent',
  'extractionPermits',
] as const satisfies readonly (keyof Policy)[];

export interface Policy {
  readonly foodReserveDays: number;
  readonly rationPercent: number;
  /** 1 open, 0 closed (GDD section 04). */
  readonly immigration: number;
  /** Whole coins per student a month, paid from the treasury at month close. */
  readonly tuitionGrant: number;
  readonly marketFeePercent: number;
  /** Taken from each wage at payment; 20 needs Ledgers (GDD section 04). */
  readonly incomeTaxPercent: number;
  /**
   * Phase 4 decision 6: saved and replayed, but with no effect until M10's forest stock arrives in Phase 5.
   * PHASE-5: the share of the forest kept from felling, and how many lumber camps may work.
   */
  readonly forestFloorPercent: number;
  readonly extractionPermits: number;
}

/** A world for reading only. Planning a command gets this, so it cannot change anything. */
export type WorldView = Readonly<Omit<World, 'accounts' | 'ledger' | 'buildings' | 'queue' | 'tileRevisions' | 'edgeRevisions' | 'edges' | 'shortages' | 'citizens' | 'households' | 'events' | 'discoveries' | 'pendingPolicy'>> & {
  readonly accounts: Readonly<Record<StoreAccount, Readonly<Balances>>>;
  readonly ledger: readonly LedgerEntry[];
  readonly buildings: readonly Building[];
  readonly queue: readonly Project[];
  readonly tileRevisions: readonly number[];
  readonly edgeRevisions: Readonly<Record<string, number>>;
  readonly edges: readonly Edge[];
  readonly shortages: readonly Shortage[];
  readonly citizens: readonly Citizen[];
  readonly households: readonly Household[];
  readonly events: readonly LifeEvent[];
  readonly discoveries: readonly Discovery[];
  readonly pendingPolicy: Readonly<Partial<Policy>>;
};

/**
 * TDD section 02's Branch record: a fork of the game at a save, never changed after it is made (Phase 6 decision 1).
 * Its log is the parent's first `commandCursor` commands, then its own.
 */
export interface Branch {
  readonly id: string;
  /** Null only for a root; 'main' has no record of its own. */
  readonly parentId: string | null;
  readonly forkTick: Tick;
  /** The checksum of the parent's save it was forked from. */
  readonly snapshotHash: string;
  readonly rulesHash: string;
  readonly commandCursor: number;
  readonly scenario: readonly string[];
}

/** Phase 9 decisions 1 and 2: an earlier settlement's building, standing empty on its cell until it is cleared. */
export interface Ruin {
  readonly id: BuildingId;
  readonly type: BuildableType;
  readonly tileId: TileId;
}

/** A campaign's later settlement: which one it is, and the ruins still standing, sorted by ID. */
export interface CampaignState {
  readonly settlement: number;
  ruins: Ruin[];
}

/**
 * What a new settlement of a campaign lands with (decision 1): the earlier one's buildings and ruins by cell, sorted by
 * cell, and its discoveries in the order made. Which of those discoveries carry over is the rules' business (decision 2).
 */
export interface Founding {
  /** 2 for the settlement after the first. */
  readonly settlement: number;
  readonly ruins: readonly { readonly type: BuildableType; readonly tileId: TileId }[];
  readonly discoveries: readonly ResearchId[];
}

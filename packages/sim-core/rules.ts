import * as content from '@civilarium/content';
import * as rival from '@civilarium/content/rival';
import * as campaign from '@civilarium/content/campaign';
import { stateHash } from './hash.ts';

/** Raise this when the engine itself starts to play the same commands differently. Content changes show by themselves. */
// phase-2.2: citizens hold the jobs, the crew refills from idle adults and children come of age (Phase 2 Task 2).
// phase-2.3: every worker walks from their own home (Task 3).
// 1.3: the crew stands down in a shortage with nothing to build (Civilarium 1.3 plan).
const RULES_VERSION = '1.3';
/** The engine's version name, shown on a save's card (Phase 6 Task 2). */
export const rulesVersion: string = RULES_VERSION;

/** State hashes refuse fractions, but rules hold some, so numbers become text. ECMAScript fixes how they are written. */
export function describeRules(value: unknown): unknown {
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(describeRules);
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(Object.entries(value).map(([key, field]) => [key, describeRules(field)]));
  }
  return value;
}

const tables = Object.fromEntries(Object.entries(content).filter(([, value]) => typeof value !== 'function'));

/**
 * Identifies the engine version and every table content exports (TDD section 02). A save made under another hash is
 * refused, because TDD section 10 forbids quietly putting new balancing tables under an old game.
 */
export const rulesHash: string = stateHash(describeRules({ version: RULES_VERSION, tables }));

/**
 * Phase 8 decision 1: a rival game's rules are the island's and the rival tables, which the island hash leaves out
 * because no island game reads them. A rival save is refused under any change to either.
 */
export const rivalRulesHash: string = stateHash(describeRules({ version: RULES_VERSION, tables, rival }));

/** Phase 9 decision 1: a campaign's later settlement plays by the island's rules and the campaign tables. */
export const campaignRulesHash: string = stateHash(describeRules({ version: RULES_VERSION, tables, campaign }));

/** The hash a world's own kind of game runs on now. */
export const currentRulesFor = (world: { readonly rival?: unknown; readonly campaign?: unknown }): string =>
  (world.rival ? rivalRulesHash : world.campaign ? campaignRulesHash : rulesHash);

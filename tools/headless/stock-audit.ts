import type { World } from '@civilarium/contracts';
import { auditLedger } from '@civilarium/sim-core';
import { playScript } from './openings.ts';
import { SCRIPTS, THEN } from './sweep.ts';
import type { ScriptName } from './sweep.ts';

// Phase 5 exit checklist: every change to a stock has a source and a sink in the ledger.

/** Where a stock's wood or fish may come from and go to, and under which causes. */
const INTO = new Map([['external:habitat', 'habitat'], ['external:regrowth', 'regrowth'], ['external:renewal', 'forest-renewal']]);

export interface StockAudit {
  readonly entries: number;
  readonly into: number;
  readonly out: number;
  /** Entries touching a stock whose other side or cause is not one of the known ones. */
  readonly strays: readonly string[];
  readonly ledgerProblems: readonly string[];
}

export function auditStocks(world: World): StockAudit {
  const touching = world.ledger.filter((e) => e.source.startsWith('store:stock:') || e.destination.startsWith('store:stock:'));
  const strays: string[] = [];
  let [into, out] = [0, 0];
  for (const e of touching) {
    const isInto = e.destination.startsWith('store:stock:');
    const ok = isInto
      ? INTO.get(e.source) === e.causeId && e.quantity > 0
      : e.causeId.startsWith('building:') && e.destination.startsWith('store:') && !e.destination.startsWith('store:stock:') && e.quantity > 0;
    if (isInto) into += 1; else out += 1;
    if (!ok) strays.push(`${e.transactionId}: ${e.source} → ${e.destination} ${e.quantity} (${e.causeId})`);
  }
  return { entries: touching.length, into, out, strays, ledgerProblems: auditLedger(world) };
}

export const scriptedAudit = (seed: string, script: ScriptName, days = 720): StockAudit =>
  auditStocks(playScript(seed, SCRIPTS[script], [], { then: THEN }, days).world);

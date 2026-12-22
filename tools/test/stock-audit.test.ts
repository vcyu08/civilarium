import { expect, test } from 'vitest';
import { scriptedAudit } from '../headless/stock-audit.ts';

// Phase 5 exit checklist: every change to a stock has a source and a sink in the ledger, over two years of play.

test.each([['aurel', 'dock'], ['aurel', 'farm'], ['balance-1', 'school']] as const)(
  '%s, %s first: every stock entry comes from habitat, regrowth or renewal, or goes to a building, and balances reconcile',
  (seed, script) => {
    const audit = scriptedAudit(seed, script);
    expect(audit.strays).toEqual([]);
    expect(audit.ledgerProblems).toEqual([]);
    // Both directions occur: the stocks open and regrow, and docks and camps draw on them.
    expect(audit.into).toBeGreaterThan(0);
    expect(audit.out).toBeGreaterThan(0);
  },
);

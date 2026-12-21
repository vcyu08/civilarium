import { expect, test } from 'vitest';
import { playOpening } from '../headless/openings.ts';

type World = ReturnType<typeof playOpening>['world'];
type Commodity = World['ledger'][number]['commodity'];
type StoreAccount = keyof World['accounts'];

// Phase 3 exit checklist: every stored good, knowledge and coin has a logged source and sink (TDD section 03).
// Four hundred and fifty days of the Writing opening with Currency known, so wages, food sales and research all run.
// Every store balance must be rebuilt, from zero, by the ledger alone, and never dip below zero on the way.

const COMMODITIES: readonly Commodity[] = ['food', 'water', 'wood', 'stone', 'knowledge', 'coins'];

test('the ledger alone rebuilds every store, and each stored commodity enters and leaves through a named outside account', () => {
  const { world } = playOpening('aurel', 'writing', ['currency']);
  const rebuilt = new Map<string, number>();
  const sources = new Map<Commodity, Set<string>>(COMMODITIES.map((c) => [c, new Set()]));
  const sinks = new Map<Commodity, Set<string>>(COMMODITIES.map((c) => [c, new Set()]));
  let negative: string | null = null;
  for (const e of world.ledger) {
    expect(e.quantity).toBeGreaterThan(0);
    expect(e.causeId).not.toBe('');
    if (e.source.startsWith('external:')) sources.get(e.commodity)?.add(e.source);
    else {
      const key = `${e.source}|${e.commodity}`;
      const left = (rebuilt.get(key) ?? 0) - e.quantity;
      rebuilt.set(key, left);
      if (left < 0 && negative === null) negative = `${key} on tick ${e.tick}`;
    }
    if (e.destination.startsWith('external:')) sinks.get(e.commodity)?.add(e.destination);
    else rebuilt.set(`${e.destination}|${e.commodity}`, (rebuilt.get(`${e.destination}|${e.commodity}`) ?? 0) + e.quantity);
  }
  expect(negative).toBeNull();
  for (const [account, balances] of Object.entries(world.accounts) as [StoreAccount, Partial<Record<Commodity, number>>][]) {
    for (const commodity of COMMODITIES) expect(`${account} ${commodity} ${rebuilt.get(`${account}|${commodity}`) ?? 0}`).toBe(`${account} ${commodity} ${balances[commodity] ?? 0}`);
  }
  for (const [key, value] of rebuilt) {
    const [account, commodity] = key.split('|') as [StoreAccount, Commodity];
    expect(`${key} ${(world.accounts[account] as Partial<Record<Commodity, number>> | undefined)?.[commodity] ?? 0}`).toBe(`${key} ${value}`);
  }
  for (const commodity of COMMODITIES) {
    expect([commodity, (sources.get(commodity)?.size ?? 0) > 0]).toEqual([commodity, true]);
    expect([commodity, (sinks.get(commodity)?.size ?? 0) > 0]).toEqual([commodity, true]);
  }
});

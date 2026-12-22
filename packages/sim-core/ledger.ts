import { centicoins, milliunits, safeInteger } from '@civilarium/contracts';
import type {
  Account, Balances, Commodity, LedgerEntry, StoreAccount, Transaction, TransactionId, World, WorldView,
} from '@civilarium/contracts';

const COMMODITIES: readonly Commodity[] = ['food', 'water', 'wood', 'stone', 'knowledge', 'coins'];

const isStore = (account: Account): account is StoreAccount => account.startsWith('store:');

const emptyBalances = (): Balances =>
  ({ food: milliunits(0), water: milliunits(0), wood: milliunits(0), stone: milliunits(0), knowledge: milliunits(0), coins: centicoins(0) });

function setBalance(balances: Balances, commodity: Commodity, value: number): void {
  if (commodity === 'coins') balances.coins = centicoins(value);
  else balances[commodity] = milliunits(value);
}

export function openStore(world: World, account: StoreAccount): void {
  if (world.accounts[account]) throw new Error(`${account} is already open`);
  world.accounts[account] = emptyBalances();
}

export function balance(world: WorldView, account: StoreAccount, commodity: Commodity): number {
  const balances = world.accounts[account];
  if (!balances) throw new Error(`${account} is not open`);
  return balances[commodity];
}

export type PostResult =
  | { readonly ok: true; readonly transactionId: TransactionId }
  | { readonly ok: false; readonly account: StoreAccount; readonly commodity: Commodity; readonly short: number };

interface Change {
  readonly account: StoreAccount;
  readonly commodity: Commodity;
  value: number;
}

/**
 * Applies a transaction whole or not at all (TDD section 03). Running short is an ordinary result;
 * a malformed transaction is a bug and throws. Nothing is written until every check has passed.
 */
export function post(world: World, transaction: Transaction): PostResult {
  const { causeId, recipeId, transfers } = transaction;
  if (causeId === '') throw new Error('a transaction needs a cause');
  if (transfers.length === 0) throw new Error(`${causeId} moves nothing`);

  const changes = new Map<string, Change>();
  const move = (account: Account, commodity: Commodity, by: number): void => {
    if (!isStore(account)) return;
    const key = `${account} ${commodity}`;
    const change = changes.get(key) ?? { account, commodity, value: balance(world, account, commodity) };
    change.value = safeInteger(change.value + by, key);
    changes.set(key, change);
  };
  for (const { source, destination, commodity, quantity } of transfers) {
    safeInteger(quantity, `${causeId} quantity`, 1);
    if (source === destination) throw new Error(`${causeId} moves ${commodity} from ${source} to itself`);
    if (!isStore(source) && !isStore(destination)) throw new Error(`${causeId} moves ${commodity} without touching a store`);
    move(source, commodity, -quantity);
    move(destination, commodity, quantity);
  }
  // Changes are in transfer order, so the shortage reported is always the same one.
  for (const { account, commodity, value } of changes.values()) {
    if (value < 0) return { ok: false, account, commodity, short: -value };
  }

  // Phase 5 Task 1: a transaction is numbered from the ledger itself, one past the last entry's, not from the entity
  // counter, so posting a new kind of entry (daily regrowth) cannot renumber the buildings, people and events that
  // follow and so change their seeded draws. IDs stay unique and increasing (TDD section 02 data contracts).
  const transactionId = ((world.ledger.at(-1)?.transactionId ?? 0) + 1) as TransactionId;
  for (const { account, commodity, value } of changes.values()) {
    const balances = world.accounts[account];
    if (balances) setBalance(balances, commodity, value);
  }
  for (const transfer of transfers) {
    const entry: LedgerEntry = { ...transfer, tick: world.tick, transactionId, causeId, ...(recipeId === undefined ? {} : { recipeId }) };
    world.ledger.push(entry);
  }
  return { ok: true, transactionId };
}

/** Rebuilds every balance from the ledger and lists the differences. Empty means every change is explained. */
export function auditLedger(world: WorldView): string[] {
  const totals = new Map<string, number>();
  const move = (account: Account, commodity: Commodity, by: number): void => {
    if (isStore(account)) totals.set(`${account} ${commodity}`, (totals.get(`${account} ${commodity}`) ?? 0) + by);
  };
  for (const { source, destination, commodity, quantity } of world.ledger) {
    move(source, commodity, -quantity);
    move(destination, commodity, quantity);
  }
  const problems: string[] = [];
  for (const account of (Object.keys(world.accounts) as StoreAccount[]).sort()) {
    for (const commodity of COMMODITIES) {
      const actual = balance(world, account, commodity);
      const expected = totals.get(`${account} ${commodity}`) ?? 0;
      if (actual !== expected) problems.push(`${account} ${commodity}: balance ${actual}, ledger ${expected}`);
    }
  }
  return problems;
}

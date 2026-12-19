import { expect, test } from 'vitest';
import { dayOfTick, tick, units } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { advance, applyCommand, runUntil } from '../clock.ts';
import type { Rules } from '../clock.ts';
import { stateHash } from '../hash.ts';
import { auditLedger, balance, openStore, post } from '../ledger.ts';
import { createWorld } from '../world.ts';

const hall = 'store:hall';

/** A stand-in command for the engine tests. Real commands arrive in Task 8. */
interface Spend {
  readonly seq: number;
  readonly wood: number;
  readonly stone: number;
}

const rules: Rules<Spend> = {
  plan: (_, command) => command.wood > 60
    ? { ok: false, reason: 'too-greedy' }
    : {
        ok: true,
        causeId: `command:${command.seq}`,
        transfers: [
          { source: hall, destination: 'external:used', commodity: 'wood', quantity: units(command.wood) },
          { source: hall, destination: 'external:used', commodity: 'stone', quantity: units(command.stone) },
        ],
      },
  dayClose: (world) => {
    post(world, { causeId: 'test-harvest', transfers: [{ source: 'external:harvest', destination: hall, commodity: 'food', quantity: units(4) }] });
  },
};

function start(): World {
  const world = createWorld('aurel');
  openStore(world, hall);
  post(world, {
    causeId: 'start',
    transfers: [
      { source: 'external:founding', destination: hall, commodity: 'wood', quantity: units(80) },
      { source: 'external:founding', destination: hall, commodity: 'stone', quantity: units(40) },
    ],
  });
  return world;
}

test('a 360-day run with no commands gives the same state hash twice', () => {
  const run = () => {
    const world = start();
    runUntil(world, [], tick(1440), rules);
    return world;
  };
  const world = run();
  expect(world.tick).toBe(1440);
  expect(balance(world, hall, 'food')).toBe(1_440_000);
  expect(auditLedger(world)).toEqual([]);
  expect(stateHash(world)).toBe(stateHash(run()));
});

test('each day has four ticks, and its stages run in the TDD order', () => {
  const seen: string[] = [];
  const note = (stage: string) => (world: World) => { seen.push(`${stage}@${dayOfTick(world.tick)}`); };
  const world = start();
  runUntil(world, [], tick(1440), {
    plan: rules.plan,
    dawn: note('dawn'), everyTick: note('tick'), dayClose: note('close'), afterSettlement: note('settled'), monthClose: note('month'),
  });
  expect(seen.slice(0, 7)).toEqual(['dawn@1', 'tick@1', 'tick@1', 'tick@1', 'tick@1', 'close@1', 'settled@1']);
  const count = (stage: string) => seen.filter((s) => s.startsWith(stage)).length;
  expect(['dawn', 'tick', 'close', 'settled', 'month'].map(count)).toEqual([360, 1440, 360, 360, 12]);
  const month = seen.indexOf('month@30');
  expect(seen[month - 1]).toBe('settled@30');
  expect(seen[month + 1]).toBe('dawn@31');
});

test('a rejected command spends nothing, whether its rule or the ledger refuses it', () => {
  for (const [command, reason] of [
    [{ seq: 1, wood: 61, stone: 1 }, 'too-greedy'],
    [{ seq: 1, wood: 60, stone: 41 }, 'insufficient-stone'],
  ] as const) {
    const world = start();
    const { accounts, ledger, nextId, map } = structuredClone(world);
    expect(applyCommand(world, command, rules)).toEqual({ ok: false, reason });
    expect({ accounts: world.accounts, ledger: world.ledger, nextId: world.nextId, map: world.map }).toEqual({ accounts, ledger, nextId, map });
    expect(world.lastSequence).toBe(1);
  }
});

test('an accepted command spends once, and resending it does nothing', () => {
  const world = start();
  const command = { seq: 7, wood: 16, stone: 4 };
  expect(applyCommand(world, command, rules).ok).toBe(true);
  const after = stateHash(world);
  expect(applyCommand(world, command, rules)).toEqual({ ok: false, reason: 'stale-sequence' });
  expect(stateHash(world)).toBe(after);
  expect(balance(world, hall, 'wood')).toBe(64_000);
});

test('logged commands apply by tick then sequence, whatever order they arrive in', () => {
  const log = [
    { tick: tick(8), command: { seq: 3, wood: 30, stone: 1 } },
    { tick: tick(4), command: { seq: 2, wood: 30, stone: 1 } }, // refused: only 20 wood is left after seq 1
    { tick: tick(4), command: { seq: 1, wood: 60, stone: 1 } },
  ];
  const run = (entries: typeof log) => {
    const world = start();
    const outcomes = runUntil(world, entries, tick(40), rules);
    return { hash: stateHash(world), outcomes };
  };
  const forward = run(log);
  expect(forward.outcomes.map((o) => [o.command.seq, o.tick, o.outcome.ok])).toEqual([[1, 4, true], [2, 4, false], [3, 8, false]]);
  expect(run([...log].reverse())).toEqual(forward);
});

test('a command applied while paused equals the same command replayed at its logged tick', () => {
  const command = { seq: 1, wood: 10, stone: 1 };
  const live = start();
  runUntil(live, [], tick(5), rules);
  applyCommand(live, command, rules);
  expect(live.tick).toBe(5);
  runUntil(live, [], tick(40), rules);
  const replay = start();
  runUntil(replay, [{ tick: tick(5), command }], tick(40), rules);
  expect(stateHash(replay)).toBe(stateHash(live));
});

test('a log that cannot be honored is refused before anything runs', () => {
  const world = start();
  advance(world, rules);
  const before = stateHash(world);
  expect(() => runUntil(world, [{ tick: tick(0), command: { seq: 1, wood: 1, stone: 1 } }], tick(9), rules)).toThrow(RangeError);
  expect(() => runUntil(world, [{ tick: tick(10), command: { seq: 1, wood: 1, stone: 1 } }], tick(9), rules)).toThrow(RangeError);
  expect(() => runUntil(world, [], tick(0), rules)).toThrow(RangeError);
  expect(stateHash(world)).toBe(before);
});

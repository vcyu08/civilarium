import { coins, DAYS_PER_MONTH, firstTickOfDay, gameDay, tick } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';
import { auditLedger, balance, createVillage, knownFromStart, openTreasury, post, TREASURY } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

/** Four of the founders on a course, a grant of 5 in force, and the treasury holding `treasury` coins. */
function island(treasury: number): { world: World; four: number[] } {
  const world = createVillage('aurel');
  knownFromStart(world, ['tools', 'writing', 'currency']);
  openTreasury(world);
  const four = world.citizens.slice(0, 4).map((c) => c.id);
  world.citizens = world.citizens.map((c) => (four.includes(c.id) ? { ...c, workplaceId: null, study: { schoolId: 1 as never, trade: 'farming', days: 0 } } : c));
  world.policy = { ...world.policy, tuitionGrant: 5 };
  const extra = balance(world, TREASURY, 'coins') - coins(treasury);
  if (extra > 0) post(world, { causeId: 'audit-setup', transfers: [{ source: TREASURY, destination: 'external:audit', commodity: 'coins', quantity: extra as never }] });
  world.tick = tick(firstTickOfDay(gameDay(DAYS_PER_MONTH)) + 3);
  return { world, four };
}

/**
 * Phase 4 exit evidence, liability handling (decision 1): the TDD's four student grants of 5 coins, then the same
 * promise with only 15 coins left when it falls due. The treasury never pays into a negative balance; the grant it
 * cannot meet is cut and recorded, naming the student.
 */
export function liabilities(): void {
  const full = island(200);
  const before = full.four.map((id) => balance(full.world, full.world.citizens.find((c) => c.id === id)?.walletId ?? 'store:none', 'coins'));
  citizenRules.monthClose?.(full.world);
  check(balance(full.world, TREASURY, 'coins') === coins(180), 'four grants did not commit 20 coins');
  full.four.forEach((id, i) => {
    const gained = balance(full.world, full.world.citizens.find((c) => c.id === id)?.walletId ?? 'store:none', 'coins') - (before[i] ?? 0);
    check(gained === coins(5), `student ${id} gained ${gained / 100}, not 5`);
  });
  check(!full.world.events.some((e) => e.kind === 'grant-cut'), 'a grant was cut with funds to spare');

  const short = island(15);
  citizenRules.monthClose?.(short.world);
  check(balance(short.world, TREASURY, 'coins') === 0, 'the treasury did not pay what it could');
  const cuts = short.world.events.filter((e) => e.kind === 'grant-cut');
  check(cuts.length === 1 && cuts[0]?.subjectIds.join() === String(short.four[3]), 'the fourth student was not the one cut');
  for (const [account, held] of Object.entries(short.world.accounts)) check(held.coins >= 0, `${account} is negative`);
  for (const w of [full.world, short.world]) check(auditLedger(w).length === 0, 'ledger problems');
}

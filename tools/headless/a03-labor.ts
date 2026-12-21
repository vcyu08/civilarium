import { firstTickOfDay, gameDay, permille, tick } from '@civilarium/contracts';
import type { Command, LoggedCommand } from '@civilarium/contracts';
import { auditLedger, createVillage, pow, runUntil } from '@civilarium/sim-core';
import { citizenRules } from '@civilarium/sim-systems';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

/**
 * A03: remove one of four average workers for a day (TDD section 11). The founding farm's crew is made average,
 * skill 1.0 at full ramp, and a logged SetPlaces command offers three of its four places on day 2 only. That day's
 * harvest must fall to 24 × 0.75^0.55 within 0.001, posted under the farm's own cause, and the staffing change
 * must be the logged command applied at that day's first tick.
 */
export function a03Labor(): void {
  const world = createVillage('aurel');
  const farm = world.buildings.find((b) => b.type === 'farm');
  if (!farm) throw new Error('no farm');
  world.citizens = world.citizens.map((c) => (farm.assignedIds.includes(c.id)
    ? { ...c, skill: { ...c.skill, farming: permille(1000) }, ramp: permille(1000) }
    : c));
  const revision = world.tileRevisions[farm.tileId - 1] ?? 0;
  const at = firstTickOfDay(gameDay(2));
  const set = (seq: number, places: number, when: number): LoggedCommand<Command> => ({
    tick: tick(when), command: { type: 'SetPlaces', seq, tick: tick(when), buildingId: farm.id, places, tileRevision: revision },
  });
  const log = [set(1, 3, at)];
  const handled = runUntil(world, log, firstTickOfDay(gameDay(3)), citizenRules);
  check(handled.length === 1 && handled[0]?.outcome.ok === true, 'the staffing change was not applied');
  const harvest = (day: number) => world.ledger.filter((e) => e.causeId === `building:${farm.id}` && e.tick >= firstTickOfDay(gameDay(day))
    && e.tick < firstTickOfDay(gameDay(day + 1)));
  const [first] = harvest(1);
  const [second] = harvest(2);
  check(first?.quantity === 24_000, `day 1 harvest: expected 24.000, got ${String(first?.quantity)}`);
  const expected = 24_000 * pow(0.75, 0.55);
  check(second !== undefined && Math.abs(second.quantity - expected) <= 1, `day 2 harvest: expected ${expected / 1000} within 0.001, got ${String(second?.quantity)}`);
  check(second?.recipeId === 'farm', 'the day 2 harvest does not cite its recipe');
  check(world.buildings.find((b) => b.id === farm.id)?.assignedIds.length === 3, 'the farm did not lose one worker');
  check(auditLedger(world).length === 0, 'ledger problems');
}

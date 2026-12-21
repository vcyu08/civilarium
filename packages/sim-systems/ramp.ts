import { RAMP } from '@civilarium/sim-core';
import { dayOfTick, permille } from '@civilarium/contracts';
import type { World } from '@civilarium/contracts';

/** M14: a worker's ramp rises 0.1 on each 30th day after their hire, until it is full. Run at dawn, before hiring. */
export function rampUp(world: World): void {
  const today = dayOfTick(world.tick);
  world.citizens = world.citizens.map((c) => {
    if (c.hiredDay === null || c.ramp >= RAMP.full) return c;
    const days = today - c.hiredDay;
    if (days <= 0 || days % RAMP.stepDays !== 0) return c;
    return { ...c, ramp: permille(Math.min(RAMP.full, c.ramp + RAMP.step)) };
  });
}

import type { Command, CommandRefusal, World } from '@civilarium/contracts';
import { villageRules } from '@civilarium/sim-core';
import type { Rules } from '@civilarium/sim-core';
import { endIllness, fallIll } from './illness.ts';
import { rampUp } from './ramp.ts';

/**
 * The game's rules: the village's, with the people models of Phase 2 around them (decision 11). The frozen fixtures
 * A02 and A06 keep to the village rules alone, so no illness draw can change them.
 */
export const citizenRules: Rules<Command, CommandRefusal> = {
  ...villageRules,
  dawn: (world: World) => {
    // Illness ends and ramps rise before the village's dawn fills places, so a death's job reopens the same day.
    endIllness(world);
    rampUp(world);
    villageRules.dawn?.(world);
  },
  monthClose: (world: World) => {
    villageRules.monthClose?.(world);
    fallIll(world);
  },
};

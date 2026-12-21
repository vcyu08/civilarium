import { coins, dayOfTick, firstTickOfDay, gameDay, ISLAND_EVENTS, permille, units } from '@civilarium/contracts';
import type {
  AnswerEvent, BuildingId, CitizenId, CommandRefusal, IslandEvent, Proposal, Transfer, World, WorldView,
} from '@civilarium/contracts';
import {
  atWork, balance, committedCoins, EVENT_RULES, EVENTS, freeBeds, HALL, hasCurrency, livingCitizens, randomFraction, reserveOf,
  SCHOOL, seedKey, settleHousehold, streams, TREASURY, treasuryFunds,
} from '@civilarium/sim-core';
import type { Plan } from '@civilarium/sim-core';
import { record } from './events.ts';
import { studentPlaces } from './school.ts';

// Phase 4 Task 7, decision 7: GDD section 05's conditional event pool, checked at month close.

export interface Eligible {
  readonly event: IslandEvent;
  readonly subjectIds: readonly CitizenId[];
  readonly buildingId: BuildingId | null;
}

const staffed = (world: WorldView, type: string) => world.buildings.some((b) => b.type === type && atWork(world, b.id));

/** Each event's trigger, read at month close: the citizens and building it is about, or null when it does not hold. */
function trigger(world: WorldView, event: IslandEvent): Omit<Eligible, 'event'> | null {
  const today = dayOfTick(world.tick);
  const none = { subjectIds: [], buildingId: null };
  const houses = world.buildings.filter((b) => b.type === 'house');
  switch (event) {
    // Checked each year on day 331: the month close at the end of day 330.
    case 'drought': return today % 360 === EVENT_RULES.droughtDay ? none : null;
    // A flood closes a river edge, so it needs a bridge across the river.
    case 'flood': return world.edges.some((e) => e.mode === 'bridge') ? none : null;
    case 'richSoil': return staffed(world, 'farm') ? none : null;
    // PHASE-5: low fish reads M10's stock; until then a staffed dock is what it could act on.
    case 'lowFish': return staffed(world, 'dock') ? none : null;
    case 'bareHillside': {
      const farms = new Set(world.buildings.filter((b) => b.type === 'farm').map((b) => b.tileId));
      const camp = world.buildings.find((b) => b.type === 'lumberCamp' && world.map.tiles[b.tileId - 1]?.neighbors.some((n) => n !== null && farms.has(n)));
      return camp ? { subjectIds: [], buildingId: camp.id } : null;
    }
    // PHASE-5: renewal restores missing trees, which only felling makes.
    case 'forestRenewal': return world.buildings.some((b) => b.type === 'lumberCamp') ? none : null;
    case 'housingPetition': return houses.length > 0 && houses.every((h) => freeBeds(world, h) === 0) ? none : null;
    case 'skilledFamily':
      return world.policy.immigration === 1 && houses.some((h) => freeBeds(world, h) >= EVENT_RULES.skilledFamily.adults) ? none : null;
    case 'unmetWater': {
      const from = firstTickOfDay(gameDay(Math.max(1, today - 29)));
      return world.shortages.some((s) => s.commodity === 'water' && s.tick >= from) ? none : null;
    }
    case 'giftedStudent': {
      const student = livingCitizens(world).filter((c) => c.study !== null && c.study.days + EVENT_RULES.giftedDays < SCHOOL.courseDays)
        .sort((a, b) => a.id - b.id)[0];
      return student ? { subjectIds: [student.id], buildingId: student.study?.schoolId ?? null } : null;
    }
    case 'busyWorkshop': return staffed(world, 'workshop') ? none : null;
    case 'tradingVisitor':
      return hasCurrency(world) && treasuryFunds(world) - committedCoins(world) >= coins(EVENT_RULES.visitor.coins) ? none : null;
    case 'hearing': return world.trust < 350 ? none : null;
    case 'feast': return balance(world, HALL, 'food') >= reserveOf(world) + units(EVENT_RULES.feast.food) ? none : null;
    case 'extraPlace': {
      const school = world.buildings.filter((b) => b.type === 'school' && atWork(world, b.id))
        .find((b) => world.citizens.filter((c) => c.study?.schoolId === b.id).length >= studentPlaces(world, b.id));
      return school ? { subjectIds: [], buildingId: school.id } : null;
    }
  }
}

/** Every event whose trigger holds now, in the pool's order, whether or not it fires in this phase. */
export const eligibleEvents = (world: WorldView): Eligible[] =>
  ISLAND_EVENTS.flatMap((event) => {
    const found = trigger(world, event);
    return found ? [{ event, ...found }] : [];
  });

/** Aurel's dry-season benchmark, days 331 to 450, when no competing shock may fire (GDD section 05). */
const inBenchmark = (world: WorldView): boolean => {
  const today = dayOfTick(world.tick);
  return world.map.origin.kind === 'aurel' && today >= EVENT_RULES.benchmark.from && today <= EVENT_RULES.benchmark.to;
};

const ready = (world: WorldView, event: IslandEvent): boolean => {
  const last = world.lastFired[event];
  return last === undefined || dayOfTick(world.tick) - dayOfTick(last) >= EVENT_RULES.cooldownDays;
};

/**
 * Month close, last: unanswered proposals lapse as declined; then, outside the benchmark, one event drawn by seed among
 * those eligible, firing now and not cooling down, is proposed (DRAFT: no document gives a monthly chance).
 */
export function islandEvents(world: World): void {
  for (const lapsed of world.proposals.filter((p) => p.tick < world.tick)) {
    record(world, 'event-answer', lapsed.subjectIds, { measurements: { event: ISLAND_EVENTS.indexOf(lapsed.event), accept: 0, lapsed: 1 }, parentEventIds: [lapsed.id] });
  }
  world.proposals = world.proposals.filter((p) => p.tick >= world.tick);
  world.extraPlaces = world.extraPlaces.filter((p) => p.untilDay >= dayOfTick(world.tick));
  if (inBenchmark(world)) return;
  const candidates = eligibleEvents(world).filter((e) => EVENTS[e.event].firesNow && ready(world, e.event));
  if (candidates.length === 0) return;
  const pick = candidates[Math.floor(randomFraction(seedKey(world.seed), streams.events, world.tick, 0, 0) * candidates.length)];
  if (!pick) return;
  const fact = record(world, 'island-event', pick.subjectIds, {
    location: pick.buildingId, measurements: { event: ISLAND_EVENTS.indexOf(pick.event) },
  });
  world.proposals.push({ id: fact.id, event: pick.event, tick: world.tick, subjectIds: pick.subjectIds, buildingId: pick.buildingId });
  world.lastFired = { ...world.lastFired, [pick.event]: world.tick };
}

/** What accepting does: the goods and coins it moves, and any change to people or places. */
function effect(world: WorldView, proposal: Proposal): { transfers: Transfer[]; change?: (next: World) => boolean } | null {
  const today = dayOfTick(world.tick);
  switch (proposal.event) {
    case 'tradingVisitor':
      if (!world.accounts[TREASURY]) return null;
      return { transfers: [
        { source: TREASURY, destination: 'external:traders', commodity: 'coins', quantity: coins(EVENT_RULES.visitor.coins) },
        { source: 'external:traders', destination: HALL, commodity: 'food', quantity: units(EVENT_RULES.visitor.food) },
      ] };
    case 'feast':
      return { transfers: [{ source: HALL, destination: 'external:feast', commodity: 'food', quantity: units(EVENT_RULES.feast.food) }] };
    case 'giftedStudent': {
      const student = world.citizens.find((c) => c.id === proposal.subjectIds[0]);
      if (student?.status !== 'living' || student.study === null) return null;
      return { transfers: [], change: (next) => {
        next.citizens = next.citizens.map((c) => (c.id === student.id && c.study
          ? { ...c, study: { ...c.study, days: Math.min(SCHOOL.courseDays - 1, c.study.days + EVENT_RULES.giftedDays) } } : c));
        return true;
      } };
    }
    case 'extraPlace': {
      const school = proposal.buildingId;
      if (school === null || !world.buildings.some((b) => b.id === school)) return null;
      return { transfers: [], change: (next) => {
        next.extraPlaces = [...next.extraPlaces, { schoolId: school, untilDay: today + EVENT_RULES.extraPlaceDays - 1 }];
        return true;
      } };
    }
    case 'skilledFamily':
      if (!world.buildings.some((b) => b.type === 'house' && freeBeds(world, b) >= EVENT_RULES.skilledFamily.adults)) return null;
      // DRAFT: "a trained trade" is read as farming, trained once at school: +0.3 skill and one level of education.
      return { transfers: [], change: (next) => {
        const before = next.citizens.length;
        if (!settleHousehold(next, { adults: EVENT_RULES.skilledFamily.adults, children: 0 })) return false;
        const arrived = new Set(next.citizens.slice(before).map((c) => c.id));
        next.citizens = next.citizens.map((c) => (arrived.has(c.id)
          ? { ...c, skill: { ...c.skill, farming: permille(Math.min(SCHOOL.maxSkill, c.skill.farming + SCHOOL.skillGain)) }, education: 1 } : c));
        record(next, 'arrival', [...arrived], { location: next.citizens.find((c) => arrived.has(c.id))?.homeId ?? null });
        return true;
      } };
    // The petition and the hearing are heard; neither has a stated effect.
    case 'housingPetition':
    case 'hearing':
      return { transfers: [] };
    default:
      return null;
  }
}

/** The answer to a proposal: accepting applies its effect in one step, and either way the answer is recorded. */
export function planAnswer(world: WorldView, { seq, proposalId, accept }: AnswerEvent): Plan<CommandRefusal> {
  const proposal = world.proposals.find((p) => p.id === proposalId);
  if (!proposal) return { ok: false, reason: 'unknown-proposal' };
  const chosen = accept ? effect(world, proposal) : { transfers: [] };
  if (chosen === null) return { ok: false, reason: 'cannot-accept' };
  return {
    ok: true, causeId: `command:${seq}`, transfers: chosen.transfers,
    commit: (next) => {
      if (accept && chosen.change && !chosen.change(next)) throw new Error(`${proposal.event} could not take effect`);
      next.proposals = next.proposals.filter((p) => p.id !== proposal.id);
      record(next, 'event-answer', proposal.subjectIds, {
        measurements: { event: ISLAND_EVENTS.indexOf(proposal.event), accept: accept ? 1 : 0, lapsed: 0 }, parentEventIds: [proposal.id],
      });
      return undefined;
    },
  };
}

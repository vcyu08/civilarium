import { ISLAND_EVENTS, POLICY_KEYS, VICTORIES } from '@civilarium/contracts';
import type { BuildingType, IslandEvent, WorldView } from '@civilarium/contracts';
import type { ChronicleEntry, ChronicleSystem } from '@civilarium/runtime/messages';
import { projectNames } from './research-panel.tsx';
import { deathReason, departureReason } from './reasons.ts';
import { victoryNames } from './victories.ts';
import { amount, buildingNames } from './words.ts';

// Phase 4 Task 10, decision 10: one sentence for each kind of record. The sentence is made from the record each time,
// never stored.

export const systemNames: Readonly<Record<ChronicleSystem, string>> = {
  people: 'People', work: 'Work', school: 'School', research: 'Research', policy: 'Policy', events: 'Events', victories: 'Victories', supplies: 'Supplies',
};

const policyNames: Readonly<Record<(typeof POLICY_KEYS)[number], string>> = {
  foodReserveDays: 'The food reserve (days)', rationPercent: 'The ration (%)', immigration: 'Immigration (1 open, 0 closed)',
  tuitionGrant: 'The tuition grant (coins)', marketFeePercent: 'The market fee (%)', incomeTaxPercent: 'The income tax (%)',
  forestFloorPercent: 'The forest floor (%)', extractionPermits: 'Extraction permits (camps)',
};

const eventTitles: Readonly<Record<IslandEvent, string>> = {
  drought: 'A drought', flood: 'A flood', richSoil: 'Rich soil', lowFish: 'Low fish', bareHillside: 'A bare hillside',
  forestRenewal: 'Forest renewal', housingPetition: 'A housing petition', skilledFamily: 'A skilled family asking to settle',
  unmetWater: 'Unmet water', giftedStudent: 'A gifted student', busyWorkshop: 'A busy workshop', tradingVisitor: 'A trading visitor',
  hearing: 'A hearing', feast: 'A feast', extraPlace: 'An extra student place',
};

/** Phase 5 Task 6: what an event that happens to the island did; the offers wait for an answer instead. */
function struck(event: IslandEvent, m: Readonly<Record<string, number>>, place: (id: number | undefined) => string): string {
  const days = m['days'] ?? 0;
  switch (event) {
    case 'drought': return `: every farm yields ${m['cut'] ?? 0}% less for ${days} days.`;
    case 'flood': return `: a bridge is closed for ${days} days.`;
    case 'richSoil': return `: one farm yields 15% more for ${days} days.`;
    case 'bareHillside': return `: the farm beside the camp yields 10% less for ${days} days.`;
    case 'lowFish': return `: the docks land half their catch for ${days} days.`;
    case 'unmetWater': return `: illness is twice as likely for ${days} days.`;
    case 'busyWorkshop': return ': the workshop saves one wood at its next cycle.';
    case 'forestRenewal': return `: ${amount(m['restored'] ?? 0)} trees grow back.`;
    default: void place; return ', waiting for an answer.';
  }
}

/** What a workplace makes, for the labor effect (decision 11: farms, docks and wells). */
const made: Readonly<Partial<Record<BuildingType, string>>> = { farm: 'food', dock: 'food', well: 'water' };

/** The sentence for an entry, naming its people as they are recorded. */
export function entryText(entry: ChronicleEntry, world: WorldView): string {
  const name = (id: number | undefined) => world.citizens.find((c) => c.id === id)?.name ?? 'Someone';
  const all = entry.subjectIds.map((id) => name(id)).join(', ');
  const first = name(entry.subjectIds[0]);
  const m = entry.measurements;
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const typeOf = (id: number | undefined) => world.buildings.find((b) => b.id === id)?.type;
  const place = (id: number | undefined) => { const t = typeOf(id); return t ? `the ${buildingNames[t].toLowerCase()}` : 'a building since pulled down'; };
  switch (entry.kind) {
    case 'birth': return `${first} was born.`;
    case 'death': return `${first} died${deathReason(m)}.`;
    case 'arrival': return `${all} arrived and settled.`;
    case 'departure': return `${all} left the island${departureReason(m)}.`;
    case 'job-change': {
      const from = m['from'] ?? 0;
      const to = m['to'] ?? 0;
      const move = to === 0 ? `${first} left ${place(from)} and is looking for work.`
        : m['study'] === 1 ? `${first} ${from === 0 ? 'began' : `left ${place(from)} to begin`} a course at ${place(to)}.`
        : `${first} ${from === 0 ? 'took work' : `left ${place(from)} for work`} at ${place(to)}.`;
      const lost = m['outputLost'];
      const fromType = typeOf(from);
      const good = fromType ? made[fromType] : undefined;
      return lost !== undefined && lost > 0 && good
        ? `${move} ${capital(place(from))} makes ${amount(lost)} ${good} a day less without ${first}'s labor.`
        : move;
    }
    case 'graduation': return `${first} finished a course.`;
    case 'policy': {
      const key = POLICY_KEYS[m['policy'] ?? 0];
      return `${key ? policyNames[key] : 'A policy'} changed from ${m['was'] ?? 0} to ${m['value'] ?? 0}.`;
    }
    case 'island-event': {
      const event = ISLAND_EVENTS[m['event'] ?? 0] ?? 'hearing';
      return `${eventTitles[event]}${struck(event, m, place)}`;
    }
    case 'event-answer': {
      const title = eventTitles[ISLAND_EVENTS[m['event'] ?? 0] ?? 'hearing'];
      return `${title}: ${m['lapsed'] === 1 ? 'no answer, so it lapsed' : m['accept'] === 1 ? 'accepted' : 'declined'}.`;
    }
    case 'victory': return `${victoryNames[VICTORIES[m['victory'] ?? 0] ?? 'prosperity']} was won, after 360 days held.`;
    case 'discovery': return `${entry.record.kind === 'discovery' ? projectNames[entry.record.project] : 'A project'} was discovered.`;
    case 'shortage-began': return `${m['water'] === 1 ? 'Water' : 'Food'} ran short.`;
    case 'shortage-ended': return `The last day of ${m['water'] === 1 ? 'water' : 'food'} running short.`;
    case 'recovery': {
      const crisis = eventTitles[ISLAND_EVENTS[m['crisis'] ?? 0] ?? 'drought'].toLowerCase();
      const what = m['fish'] === 1 ? 'The fish stock' : m['water'] === 1 ? 'Water coverage' : 'Food coverage';
      return `${what} is back where it stood before ${crisis}, ${m['days'] ?? 0} days after it began.`;
    }
    default: return 'Something was recorded.';
  }
}

/** Where its record is kept, said plainly. */
export function recordText(entry: ChronicleEntry): string {
  switch (entry.record.kind) {
    case 'event': return `Record ${entry.record.id}`;
    case 'discovery': return 'Research record';
    case 'shortage': return 'Shortage record';
  }
}

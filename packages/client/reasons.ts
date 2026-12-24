// Civilarium 1.1 Task 2 (decision 2): why someone died or left, from what the death or departure recorded. The
// announcements and the chronicle both use these words. A record from an earlier save, made before causes were
// stored, adds nothing.

type Measurements = Readonly<Record<string, number>>;

/** The limits of M01's K, as a death's `crowded` numbers them from 1. */
const OUTGROWN = ['its food could support', 'its water could support', 'its beds could hold'] as const;

/** What follows "Mira died": illness, or the limit the village outgrew; nothing at the baseline rate. */
export function deathReason(m: Measurements): string {
  if (m['illness'] === 1) return ' of illness';
  const limit = OUTGROWN[(m['crowded'] ?? 0) - 1];
  return limit ? ` when the village had more people than ${limit}` : '';
}

const months = (n: number): string => (n === 1 ? 'a month' : `${n} months`);

/** What follows "Tomas and Ana left the island": the months short of food or water, and of low trust. */
export function departureReason(m: Measurements): string {
  const staples = m['staplesMonths'];
  const trust = m['trustMonths'];
  if (staples === undefined || trust === undefined) return '';
  const short = [m['food'] === 1 ? 'food' : '', m['water'] === 1 ? 'water' : ''].filter(Boolean).join(' and ');
  const parts = [
    staples > 0 && short ? `${months(staples)} short of ${short}` : '',
    trust > 0 ? `${months(trust)} of low trust` : '',
  ].filter(Boolean);
  return parts.length > 0 ? ` after ${parts.join(' and ')}` : '';
}

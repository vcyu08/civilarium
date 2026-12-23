import type { WorldView } from '@civilarium/contracts';
import { isDrySeason } from '@civilarium/runtime/messages';
import type { Speed } from '@civilarium/runtime/messages';
import type { Settings } from './settings.ts';

// Phase 9 Task 4 (decision 3): what the island sounds like, read from the world and never written to it. Levels are
// gains from 0 to 1; sound is outside the simulation, so these are ordinary numbers.

export interface Soundscape {
  readonly wind: number;
  readonly water: number;
  /** The knocks of work, and the seconds between them; none while paused or with no one at work. */
  readonly work: number;
  readonly workEvery: number | null;
  /** The stand-in music, approved as it stands (Phase 9 Task 10), one quiet drone, until there is real music. */
  readonly music: number;
}

/** Seconds between knocks of work at each speed. */
const KNOCKS: Readonly<Record<Speed, number>> = { 1: 1.2, 5: 0.6, 20: 0.3 };

export function soundscape(world: WorldView, speed: Speed | null): Soundscape {
  const dry = isDrySeason(world);
  // Paused, the island goes quiet but not silent.
  const hush = speed === null ? 0.5 : 1;
  const working = world.buildings.some((b) => b.type !== 'hall' && b.assignedIds.length > 0);
  return {
    wind: (dry ? 0.7 : 0.4) * hush,
    water: (dry ? 0.25 : 0.6) * hush,
    work: speed !== null && working ? 0.5 : 0,
    workEvery: speed !== null && working ? KNOCKS[speed] : null,
    music: 0.5,
  };
}

/** The gains to play: the soundscape under the sliders, and the master mute over all. */
export interface Mix extends Soundscape {
  readonly master: number;
  /** Bells ring at one level, under the master mute only. */
  readonly bell: number;
}

export function mix({ sound }: Settings, scape: Soundscape): Mix {
  const ambience = sound.ambience / 100;
  return {
    master: sound.muted ? 0 : 1,
    music: scape.music * (sound.music / 100),
    wind: scape.wind * ambience, water: scape.water * ambience, work: scape.work * ambience,
    workEvery: scape.workEvery,
    bell: 0.6,
  };
}

import type { Mix } from './sound-plan.ts';

// Phase 9 Task 4 (decision 3): every sound is made in the browser with Web Audio, with no asset files and no new
// dependency. The engine only plays what it is given; it never sees the world.

/** How fast a gain follows a change, in seconds: quick enough to hear, slow enough not to click. */
const GLIDE = 0.4;

function noiseBuffer(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = buffer.getChannelData(0);
  // Sound is outside the simulation, so ordinary randomness is fine here.
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Noise through a filter into its own gain, looping: the wind and the water. */
function noiseBed(context: AudioContext, buffer: AudioBuffer, type: BiquadFilterType, frequency: number, q: number, out: AudioNode): GainNode {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  const gain = context.createGain();
  gain.gain.value = 0;
  source.connect(filter).connect(gain).connect(out);
  source.start();
  return gain;
}

/** What is playing, for the settings panel's tests and for anyone checking by hand. */
export interface Heard {
  readonly state: AudioContextState;
  readonly mix: Mix | null;
  readonly bells: number;
}

export class SoundEngine {
  readonly #context: AudioContext;
  readonly #master: GainNode;
  readonly #music: GainNode;
  readonly #wind: GainNode;
  readonly #water: GainNode;
  readonly #work: GainNode;
  readonly #noise: AudioBuffer;
  #mix: Mix | null = null;
  #bells = 0;
  #knocks: ReturnType<typeof setInterval> | null = null;
  #every: number | null = null;

  /** Browsers allow sound only after the player does something, so this is called from the first press of Play. */
  constructor() {
    const context = new AudioContext();
    this.#context = context;
    this.#master = context.createGain();
    this.#master.gain.value = 0;
    this.#master.connect(context.destination);
    this.#noise = noiseBuffer(context);
    this.#wind = noiseBed(context, this.#noise, 'bandpass', 500, 0.6, this.#master);
    this.#water = noiseBed(context, this.#noise, 'lowpass', 900, 0.4, this.#master);
    this.#work = context.createGain();
    this.#work.gain.value = 0;
    this.#work.connect(this.#master);
    // Approved as it stands (Phase 9 Task 10; a known limit): the music is one quiet drone, two low tones a little apart, until there is real music.
    this.#music = context.createGain();
    this.#music.gain.value = 0;
    this.#music.connect(this.#master);
    for (const frequency of [110, 110.7, 164.8]) {
      const tone = context.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      const quiet = context.createGain();
      quiet.gain.value = 0.08;
      tone.connect(quiet).connect(this.#music);
      tone.start();
    }
    // Closing the game straight after Play closes the context before it resumes; that is not a fault.
    context.resume().catch(() => undefined);
  }

  #glide(gain: GainNode, to: number): void {
    gain.gain.setTargetAtTime(to, this.#context.currentTime, GLIDE);
  }

  set(mix: Mix): void {
    const before = this.#mix;
    this.#mix = mix;
    if (before?.master !== mix.master) this.#glide(this.#master, mix.master);
    if (before?.music !== mix.music) this.#glide(this.#music, mix.music);
    if (before?.wind !== mix.wind) this.#glide(this.#wind, mix.wind * 0.5);
    if (before?.water !== mix.water) this.#glide(this.#water, mix.water * 0.4);
    if (before?.work !== mix.work) this.#glide(this.#work, mix.work);
    if (mix.workEvery !== this.#every) {
      this.#every = mix.workEvery;
      if (this.#knocks !== null) clearInterval(this.#knocks);
      this.#knocks = mix.workEvery === null ? null : setInterval(() => { this.#knock(); }, mix.workEvery * 1000);
    }
  }

  /** One knock of work: a short, low, muffled thump. */
  #knock(): void {
    const at = this.#context.currentTime;
    const tone = this.#context.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(180, at);
    tone.frequency.exponentialRampToValueAtTime(90, at + 0.08);
    const gain = this.#context.createGain();
    gain.gain.setValueAtTime(0.25, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.12);
    tone.connect(gain).connect(this.#work);
    tone.start(at);
    tone.stop(at + 0.13);
  }

  /** The warning bell: a struck bell's inharmonic partials, each dying away at its own rate. */
  bell(): void {
    this.#bells += 1;
    const at = this.#context.currentTime;
    const level = this.#mix?.bell ?? 0.6;
    for (const [ratio, loudness, ring] of [[1, 1, 2.6], [2.4, 0.5, 1.8], [3.0, 0.35, 1.4], [4.5, 0.2, 0.9], [5.4, 0.12, 0.6]] as const) {
      const tone = this.#context.createOscillator();
      tone.type = 'sine';
      tone.frequency.value = 523.25 * ratio;
      const gain = this.#context.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.25 * level * loudness, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + ring);
      tone.connect(gain).connect(this.#master);
      tone.start(at);
      tone.stop(at + ring + 0.05);
    }
  }

  get heard(): Heard {
    return { state: this.#context.state, mix: this.#mix, bells: this.#bells };
  }

  close(): void {
    if (this.#knocks !== null) clearInterval(this.#knocks);
    this.#context.close().catch(() => undefined);
  }
}

/** The engine playing now, if any. Tests and the profiler read it; nothing else does. */
export const playing: { engine: SoundEngine | null } = { engine: null };

import { tick } from '@civilarium/contracts';
import { fromWords, highWord, lowWord } from '../float-bits.ts';
import { exp, log, pow } from '../math.ts';
import { randomFraction, seedKey } from '../random.ts';

export const SAMPLES = 20_000;

type Sample = readonly [args: readonly number[], result: number];

const key = seedKey('golden');
const fraction = (subject: number, draw: number) => randomFraction(key, 0, tick(0), subject, draw);

/** Inputs come from the pinned generator, so a digest covers it as well as the math. */
export const sweeps: Readonly<Record<string, (i: number) => Sample>> = {
  random: (i) => [[i], fraction(0, i)],
  exp: (i) => {
    const x = fraction(1, i) * 1450 - 742;
    return [[x], exp(x)];
  },
  expSmall: (i) => {
    const x = fraction(2, i) * 4 - 2;
    return [[x], exp(x)];
  },
  log: (i) => {
    const x = fromWords(Math.floor(fraction(3, i) * 0x7ff00000), Math.floor(fraction(4, i) * 0x100000000));
    return [[x], log(x)];
  },
  logNearOne: (i) => {
    const x = 0.5 + fraction(5, i);
    return [[x], log(x)];
  },
  pow: (i) => {
    const args = [fraction(6, i) * 100, fraction(7, i) * 200 - 100] as const;
    return [args, pow(...args)];
  },
  farmYield: (i) => {
    const x = fraction(8, i) * 3;
    return [[x, 0.55], pow(x, 0.55)];
  },
};

/** 32-bit FNV-1a over the exact bits of every result in a sweep. */
export function digest(sweep: (i: number) => Sample): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < SAMPLES; i += 1) {
    const result = sweep(i)[1];
    for (const word of [highWord(result), lowWord(result)]) {
      for (let shift = 0; shift < 32; shift += 8) hash = Math.imul(hash ^ ((word >>> shift) & 255), 0x01000193) >>> 0;
    }
  }
  return hash.toString(16).padStart(8, '0');
}

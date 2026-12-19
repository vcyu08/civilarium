import { highWord, lowWord } from '../float-bits.ts';
import { exp, log, pow } from '../math.ts';
import { digest, sweeps } from './samples.ts';

const bits = (x: number): string =>
  [highWord(x), lowWord(x)].map((word) => word.toString(16).padStart(8, '0')).join('');

/**
 * Pinned results, checked against 60-digit decimals when recorded. A change here invalidates every earlier save
 * and replay, so a failure means the code is wrong, never the value.
 */
const pinned: readonly (readonly [name: string, actual: () => string, expected: string])[] = [
  ['exp(1)', () => bits(exp(1)), '4005bf0a8b14576a'],
  ['exp(-0.00125)', () => bits(exp(-0.00125)), '3feff5c4329d9dfd'],
  ['exp(-745)', () => bits(exp(-745)), '0000000000000001'],
  ['log(2)', () => bits(log(2)), '3fe62e42fefa39ef'],
  ['log(0.1)', () => bits(log(0.1)), 'c0026bb1bbb55515'],
  ['log(5e-324)', () => bits(log(5e-324)), 'c0874385446d71c3'],
  ['pow(0.75, 0.55)', () => bits(pow(0.75, 0.55)), '3feb5129ad10dc24'],
  ['pow(1.25, 0.55)', () => bits(pow(1.25, 0.55)), '3ff216d8e4d7ad60'],
  ['pow(3.7, 0.35)', () => bits(pow(3.7, 0.35)), '3ff94adccdfa5826'],
  ['pow(10, -300)', () => bits(pow(10, -300)), '01a56e1fc2f8f359'],
];

const pinnedDigests: Readonly<Record<string, string>> = {
  random: '82d765b9',
  exp: '4f0b4598',
  expSmall: '1a399cc2',
  log: '4da0701d',
  logNearOne: 'f6652a58',
  pow: '862b0e2c',
  farmYield: 'a583d4cd',
};

/** Compares this JavaScript engine with the pinned results. Shared by the tests and the Safari check page. */
export function goldenMismatches(): string[] {
  const wrong: string[] = [];
  for (const [name, actual, expected] of pinned) {
    const got = actual();
    if (got !== expected) wrong.push(`${name}: expected ${expected}, got ${got}`);
  }
  for (const [name, sweep] of Object.entries(sweeps)) {
    const got = digest(sweep);
    const expected = pinnedDigests[name] ?? 'missing';
    if (got !== expected) wrong.push(`${name} sweep: expected ${expected}, got ${got}`);
  }
  return wrong;
}

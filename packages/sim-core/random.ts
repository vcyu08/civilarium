import { safeInteger } from '@civilarium/contracts';
import type { Tick } from '@civilarium/contracts';

/**
 * TDD section 03: separate domains, so adding a draw to one system never shifts another's.
 * These numbers are part of every saved world. Add new ones; never change or reuse one.
 */
export const streams = { weather: 1, decisions: 2 } as const;

export type SeedKey = readonly [low: number, high: number];
type Words = readonly [number, number, number, number];

/** High 32 bits of a 64-bit product, through 16-bit halves because a double cannot hold it all. */
function multiplyHigh(a: number, b: number): number {
  const aLow = a & 0xffff;
  const aHigh = a >>> 16;
  const bLow = b & 0xffff;
  const bHigh = b >>> 16;
  const middle = aHigh * bLow + ((aLow * bLow) >>> 16);
  const carry = aLow * bHigh + (middle & 0xffff);
  return (aHigh * bHigh + Math.floor(middle / 65536) + Math.floor(carry / 65536)) >>> 0;
}

/** Philox4x32-10 (Salmon et al., 2011): a pure function from a 128-bit counter and 64-bit key to 128 bits. */
export function philox4x32(counter: Words, key: SeedKey): Words {
  let [a, b, c, d] = counter;
  let [k0, k1] = key;
  for (let round = 0; round < 10; round += 1) {
    const high0 = multiplyHigh(0xd2511f53, a);
    const low0 = Math.imul(0xd2511f53, a) >>> 0;
    const high1 = multiplyHigh(0xcd9e8d57, c);
    const low1 = Math.imul(0xcd9e8d57, c) >>> 0;
    [a, b, c, d] = [(high1 ^ b ^ k0) >>> 0, low1, (high0 ^ d ^ k1) >>> 0, low0];
    k0 = (k0 + 0x9e3779b9) >>> 0;
    k1 = (k1 + 0xbb67ae85) >>> 0;
  }
  return [a, b, c, d];
}

function utf8(text: string): number[] {
  const bytes: number[] = [];
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0;
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 63));
    else if (code < 0x10000) bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
    else bytes.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 63), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
  }
  return bytes;
}

/** Turns the World record's text seed into a generator key with 64-bit FNV-1a. */
export function seedKey(seed: string): SeedKey {
  let hash = 0xcbf29ce484222325n;
  for (const byte of utf8(seed)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return [Number(hash & 0xffffffffn), Number(hash >> 32n)];
}

function word(value: number, what: string): number {
  if (safeInteger(value, what, 0) > 0xffffffff) throw new RangeError(`${what} ${value} does not fit 32 bits`);
  return value;
}

function block(seed: SeedKey, stream: number, at: Tick, subject: number, draw: number): Words {
  return philox4x32([word(draw, 'draw'), word(subject, 'subject'), word(at, 'tick'), word(stream, 'stream')], seed);
}

export const randomUint32 = (seed: SeedKey, stream: number, at: Tick, subject: number, draw: number): number =>
  block(seed, stream, at, subject, draw)[0];

/** A multiple of 2^-53 in [0, 1). */
export function randomFraction(seed: SeedKey, stream: number, at: Tick, subject: number, draw: number): number {
  const [a, b] = block(seed, stream, at, subject, draw);
  return ((a >>> 5) * 67108864 + (b >>> 6)) / 9007199254740992;
}

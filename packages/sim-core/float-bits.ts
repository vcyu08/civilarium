// DataView takes an explicit byte order, so these do not depend on the machine's own.
const view = new DataView(new ArrayBuffer(8));

export function highWord(x: number): number {
  view.setFloat64(0, x);
  return view.getUint32(0);
}

export function lowWord(x: number): number {
  view.setFloat64(0, x);
  return view.getUint32(4);
}

export function fromWords(high: number, low: number): number {
  view.setUint32(0, high);
  view.setUint32(4, low);
  return view.getFloat64(0);
}

/** Clears the low 32 bits, leaving a value short enough to multiply without rounding. */
export const truncateLow = (x: number): number => fromWords(highWord(x), 0);

/** 2^k for exponents of normal numbers, -1022 to 1023. */
const powerOfTwo = (k: number): number => fromWords((k + 1023) << 20, 0);

/** y * 2^k, rounded once even when the result is subnormal. */
export function scaleByPowerOfTwo(y: number, k: number): number {
  if (k > 1023) return y * powerOfTwo(1023) * powerOfTwo(k - 1023);
  if (k < -1022) return y * powerOfTwo(-900) * powerOfTwo(k + 900);
  return y * powerOfTwo(k);
}

/*
 * Pinned exp, log and pow (TDD section 03). Math.exp and friends may differ between engines; these use only
 * + - * / and bit operations, which IEEE 754 and ECMAScript define exactly. Do not reorder any expression:
 * the rounding of each step is part of the result.
 *
 * exp and pow match fdlibm bit for bit; log sums its last step in a different order, within 1 ulp.
 * Adapted from fdlibm (e_exp.c, e_log.c, e_pow.c), which carries this notice:
 *
 * Copyright (C) 1993, 2004 by Sun Microsystems, Inc. All rights reserved.
 * Permission to use, copy, modify, and distribute this software is freely granted,
 * provided that this notice is preserved.
 */
import { fromWords, highWord, lowWord, scaleByPowerOfTwo, truncateLow } from './float-bits.ts';

const LN2_HI = 6.93147180369123816490e-01;
const LN2_LO = 1.90821492927058770002e-10;
const INV_LN2 = 1.44269504088896338700e+00;

/** Coefficients shared by exp and the final step of pow. */
function expRemainder(t: number): number {
  return t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05
    + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
}

function finite(result: number, call: string): number {
  if (!Number.isFinite(result)) throw new RangeError(`${call} is not a finite number`);
  return result;
}

/** e^x. Throws when x is not finite or the result overflows; underflows to 0. */
export function exp(x: number): number {
  finite(x, 'exp argument');
  if (x > 709.782712893384) throw new RangeError(`exp(${x}) is not a finite number`);
  if (x < -745.1332191019411) return 0;
  if (Math.abs(x) < 3.725290298461914e-9) return 1 + x;
  // Reduce to x = k ln2 + (hi - lo) with the remainder at most half of ln2.
  const k = Math.abs(x) > 0.34657359027997264 ? Math.trunc(INV_LN2 * x + (x < 0 ? -0.5 : 0.5)) : 0;
  const hi = x - k * LN2_HI;
  const lo = k * LN2_LO;
  const r = hi - lo;
  const c = r - expRemainder(r * r);
  if (k === 0) return 1 - ((r * c) / (c - 2) - r);
  return finite(scaleByPowerOfTwo(1 - ((lo - (r * c) / (2 - c)) - hi), k), `exp(${x})`);
}

/** Natural logarithm. Throws unless x is finite and positive. */
export function log(x: number): number {
  if (!(x > 0)) throw new RangeError(`log(${x}) is undefined`);
  finite(x, 'log argument');
  let k = 0;
  let scaled = x;
  if (x < 2.2250738585072014e-308) {
    k = -54;
    scaled = x * 18014398509481984; // 2^54 lifts a subnormal into the normal range
  }
  // Split x = 2^k (1 + f) with 1 + f between sqrt(1/2) and sqrt(2).
  const high = highWord(scaled);
  const mantissa = high & 0xfffff;
  const carry = (mantissa + 0x95f64) & 0x100000;
  k += (high >>> 20) - 1023 + (carry >>> 20);
  const f = fromWords(mantissa | (carry ^ 0x3ff00000), lowWord(scaled)) - 1;
  const s = f / (2 + f);
  const z = s * s;
  const w = z * z;
  const even = w * (3.999999999940941908e-01 + w * (2.222219843214978396e-01 + w * 1.531383769920937332e-01));
  const odd = z * (6.666666666666735130e-01 + w * (2.857142874366239149e-01
    + w * (1.818357216161805012e-01 + w * 1.479819860511658591e-01)));
  const halfSquare = 0.5 * f * f;
  return s * (halfSquare + (even + odd)) + k * LN2_LO - halfSquare + f + k * LN2_HI;
}

/** base^exponent for a nonnegative base. Throws when undefined, not finite or overflowing; underflows to 0. */
export function pow(base: number, exponent: number): number {
  finite(base, 'pow base');
  finite(exponent, 'pow exponent');
  if (base < 0) throw new RangeError(`pow(${base}, ${exponent}) has a negative base`);
  if (Math.abs(exponent) > 2147483648) throw new RangeError(`pow exponent ${exponent} is out of range`);
  if (exponent === 0 || base === 1) return 1;
  if (base === 0) {
    if (exponent < 0) throw new RangeError('pow(0, negative) is undefined');
    return 0;
  }

  // Split base = 2^n * ax, with ax near 1 or 1.5.
  let n = 0;
  let ax = base;
  if (base < 2.2250738585072014e-308) {
    ax = base * 9007199254740992; // 2^53
    n = -53;
  }
  let ix = highWord(ax);
  n += (ix >>> 20) - 1023;
  const mantissa = ix & 0xfffff;
  ix = mantissa | 0x3ff00000;
  let nearOneAndHalf = false;
  if (mantissa > 0x3988e) {
    if (mantissa < 0xbb67a) {
      nearOneAndHalf = true;
    } else {
      n += 1;
      ix -= 0x100000;
    }
  }
  ax = fromWords(ix, lowWord(ax));
  const breakpoint = nearOneAndHalf ? 1.5 : 1;
  const logHigh = nearOneAndHalf ? 5.84962487220764160156e-01 : 0;
  const logLow = nearOneAndHalf ? 1.35003920212974897128e-08 : 0;

  // log2(ax) in extra precision, as t1 + t2.
  let u = ax - breakpoint;
  let v = 1 / (ax + breakpoint);
  const ss = u * v;
  const sHigh = truncateLow(ss);
  let tHigh = fromWords(((ix >> 1) | 0x20000000) + 0x80000 + (nearOneAndHalf ? 0x40000 : 0), 0);
  let tLow = ax - (tHigh - breakpoint);
  const sLow = v * ((u - sHigh * tHigh) - sHigh * tLow);
  let s2 = ss * ss;
  let r = s2 * s2 * (5.99999999999994648725e-01 + s2 * (4.28571428578550184252e-01 + s2 * (3.33333329818377432918e-01
    + s2 * (2.72728123808534006489e-01 + s2 * (2.30660745775561754067e-01 + s2 * 2.06975017800338417784e-01)))));
  r += sLow * (sHigh + ss);
  s2 = sHigh * sHigh;
  tHigh = truncateLow(3 + s2 + r);
  tLow = r - ((tHigh - 3) - s2);
  u = sHigh * tHigh;
  v = sLow * tHigh + tLow * ss;
  let pHigh = truncateLow(u + v);
  let pLow = v - (pHigh - u);
  const zHigh = 9.61796700954437255859e-01 * pHigh;
  const zLow = -7.02846165095275826516e-09 * pHigh + pLow * 9.61796693925975554329e-01 + logLow;
  const t1 = truncateLow(((zHigh + zLow) + logHigh) + n);
  const t2 = zLow - (((t1 - n) - logHigh) - zHigh);

  // exponent * log2(base), as pHigh + pLow.
  const yHigh = truncateLow(exponent);
  pLow = (exponent - yHigh) * t1 + exponent * t2;
  pHigh = yHigh * t1;
  const total = pLow + pHigh;
  if (total > 1025) throw new RangeError(`pow(${base}, ${exponent}) is not a finite number`);
  if (total < -1080) return 0;

  // 2^total = 2^whole * 2^fraction.
  const whole = Math.floor(total + 0.5);
  pHigh -= whole;
  const t = truncateLow(pLow + pHigh);
  u = t * 6.93147182464599609375e-01;
  v = (pLow - (t - pHigh)) * 6.93147180559945286227e-01 + t * -1.90465429995776804525e-09;
  const z = u + v;
  const w = v - (z - u);
  const q = z - expRemainder(z * z);
  const fraction = 1 - (((z * q) / (q - 2) - (w + z * w)) - z);
  return finite(scaleByPowerOfTwo(fraction, whole), `pow(${base}, ${exponent})`);
}

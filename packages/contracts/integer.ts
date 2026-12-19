/**
 * Boundary check from TDD section 02: reject nonfinite or unsafe integers.
 * Adding 0 turns -0 into 0, because the two compare equal but encode to different bytes in a state hash.
 */
export function safeInteger(value: unknown, what: string, min = -Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min) {
    throw new RangeError(`${what} must be a safe integer of at least ${min}, got ${String(value)}`);
  }
  return value + 0;
}

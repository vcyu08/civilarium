import { safeInteger } from './integer.ts';

declare const unit: unique symbol;

/** Money, in hundredths of a coin (TDD section 02). */
export type Centicoins = number & { readonly [unit]: 'centicoins' };
/** Goods, in thousandths of a unit (TDD section 02). */
export type Milliunits = number & { readonly [unit]: 'milliunits' };
export type Amount = Centicoins | Milliunits;
/**
 * A fraction in thousandths, so 1.3 is 1300. Skill, ramp and weights change in fixed steps (M14), and a float would
 * drift as the steps add up (TDD section 02).
 */
export type Permille = number & { readonly [unit]: 'permille' };

export const centicoins = (value: number): Centicoins => safeInteger(value, 'centicoins') as Centicoins;
export const milliunits = (value: number): Milliunits => safeInteger(value, 'milliunits') as Milliunits;
export const permille = (value: number): Permille => safeInteger(value, 'permille') as Permille;

/**
 * Scales a decimal to its stored integer. 1.15 * 100 is not exactly 115 in floating point, so round first,
 * then divide back: the result equals the input only if the input had no finer digits to lose.
 */
function toStored(value: number, scale: number, what: string): number {
  const stored = safeInteger(Math.round(value * scale), what);
  if (stored / scale !== value) throw new RangeError(`${value} is finer than one ${what} step`);
  return stored;
}

export const coins = (value: number): Centicoins => toStored(value, 100, 'centicoins') as Centicoins;
export const units = (value: number): Milliunits => toStored(value, 1000, 'milliunits') as Milliunits;

/** For display only. Simulation state stays in stored integers. */
export const toCoins = (amount: Centicoins): number => amount / 100;
/** For display only. Simulation state stays in stored integers. */
export const toUnits = (amount: Milliunits): number => amount / 1000;

export const add = <T extends Amount>(a: T, b: T): T => safeInteger(a + b, 'sum') as T;
export const subtract = <T extends Amount>(a: T, b: T): T => safeInteger(a - b, 'difference') as T;
export const multiply = <T extends Amount>(amount: T, count: number): T =>
  safeInteger(amount * safeInteger(count, 'count'), 'product') as T;

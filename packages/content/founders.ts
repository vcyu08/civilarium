import type { Benefit, StartFacility } from '@civilarium/contracts';

/** Phase 2 decision 5: adulthood at 16. A year is twelve 30-day months (GDD section 02). */
export const ADULT_AGE = 16;
export const DAYS_PER_YEAR = 360;

/** Where a founder works: a starting building, the crew (who work at the hall), or nowhere yet. */
export type FounderJob = Exclude<StartFacility, 'hall' | 'house'> | 'crew' | null;

export interface Founder {
  /** For display only. The record is the citizen's ID. */
  readonly name: string;
  /** Whole years on day 1. */
  readonly age: number;
  /** The day of the first year on which they turn a year older, from 2 to 360, so ages on day 1 are exact. */
  readonly birthday: number;
  readonly household: string;
  /** The starting houses in ID order, from 0 (house A) to 3 (house D). */
  readonly house: 0 | 1 | 2 | 3;
  readonly job: FounderJob;
  /** M14 farming skill in thousandths. Every other skill is 1000. */
  readonly farming?: number;
  readonly parents: readonly string[];
  /** M09 weights in thousandths, summing to 1000. */
  readonly weights: Readonly<Record<Benefit, number>>;
}

const w = (security: number, income: number, learning: number, relationships: number, creativity: number) =>
  ({ security, income, learning, relationships, creativity });

/** The twenty founders, as approved in docs/Civilarium_Founders.md. Households take IDs in order of first mention. */
export const FOUNDERS: readonly Founder[] = [
  { name: 'Elara', age: 34, birthday: 120, household: 'Elara', house: 0, job: 'farm', farming: 1300, parents: [], weights: w(150, 50, 400, 150, 250) },
  { name: 'Corin', age: 36, birthday: 300, household: 'Elara', house: 0, job: 'farm', farming: 900, parents: [], weights: w(400, 150, 50, 300, 100) },
  { name: 'Joss', age: 29, birthday: 45, household: 'Joss', house: 1, job: 'farm', farming: 900, parents: [], weights: w(300, 200, 100, 250, 150) },
  { name: 'Odo', age: 41, birthday: 210, household: 'Odo', house: 1, job: 'farm', farming: 900, parents: [], weights: w(350, 200, 50, 250, 150) },
  { name: 'Hedda', age: 58, birthday: 330, household: 'Hedda', house: 0, job: 'well', parents: [], weights: w(400, 100, 100, 300, 100) },
  { name: 'Bram', age: 61, birthday: 15, household: 'Hedda', house: 0, job: null, parents: [], weights: w(300, 100, 150, 350, 100) },
  { name: 'Ilse', age: 44, birthday: 170, household: 'Rafe', house: 2, job: 'lumberCamp', parents: [], weights: w(250, 150, 100, 200, 300) },
  { name: 'Ada', age: 33, birthday: 260, household: 'Tobin', house: 3, job: 'lumberCamp', parents: [], weights: w(200, 150, 150, 200, 300) },
  { name: 'Lena', age: 27, birthday: 80, household: 'Joss', house: 1, job: 'crew', parents: [], weights: w(200, 250, 150, 200, 200) },
  { name: 'Rafe', age: 45, birthday: 240, household: 'Rafe', house: 2, job: 'crew', parents: [], weights: w(350, 250, 50, 200, 150) },
  { name: 'Tobin', age: 38, birthday: 150, household: 'Tobin', house: 3, job: 'crew', parents: [], weights: w(300, 300, 50, 200, 150) },
  { name: 'Garrick', age: 50, birthday: 20, household: 'Garrick', house: 3, job: 'crew', parents: [], weights: w(400, 250, 50, 200, 100) },
  { name: 'Nell', age: 23, birthday: 345, household: 'Nell', house: 2, job: null, parents: [], weights: w(150, 200, 300, 150, 200) },
  { name: 'Yara', age: 19, birthday: 100, household: 'Garrick', house: 3, job: null, parents: ['Garrick'], weights: w(150, 250, 250, 200, 150) },
  { name: 'Sella', age: 15, birthday: 200, household: 'Odo', house: 1, job: null, parents: ['Odo'], weights: w(250, 200, 200, 200, 150) },
  { name: 'Mira', age: 14, birthday: 90, household: 'Elara', house: 0, job: null, parents: ['Elara', 'Corin'], weights: w(150, 100, 400, 150, 200) },
  { name: 'Kit', age: 13, birthday: 260, household: 'Rafe', house: 2, job: null, parents: ['Rafe', 'Ilse'], weights: w(200, 100, 300, 200, 200) },
  { name: 'Tam', age: 9, birthday: 40, household: 'Elara', house: 0, job: null, parents: ['Elara', 'Corin'], weights: w(200, 100, 250, 250, 200) },
  { name: 'Pip', age: 6, birthday: 190, household: 'Joss', house: 1, job: null, parents: ['Joss', 'Lena'], weights: w(200, 200, 200, 200, 200) },
  { name: 'Wren', age: 3, birthday: 310, household: 'Joss', house: 1, job: null, parents: ['Joss', 'Lena'], weights: w(200, 200, 200, 200, 200) },
];

/**
 * Names for everyone who joins after the founders, used in turn. After the last, the list repeats with a number:
 * the 21st newcomer is "Aster 2".
 */
export const ARRIVAL_NAMES: readonly string[] = [
  'Aster', 'Brin', 'Cael', 'Dara', 'Eamon', 'Fen', 'Greta', 'Hale', 'Iona', 'Jory',
  'Kesh', 'Liv', 'Moss', 'Nia', 'Orin', 'Perrin', 'Quill', 'Rhea', 'Sol', 'Tove',
];

/** GDD section 02: each adult founder holds 10 private coins. */
export const FOUNDER_COINS = 10;

/**
 * The household that the Phase 1 harness's fixed arrivals on days 30 and 60 bring, and the shape of an M13 arrival:
 * one adult and one child, of no particular leaning. M13: the adult brings 10 coins.
 */
export const ARRIVING_HOUSEHOLD = {
  adultAge: 25,
  childAge: 5,
  coins: 10,
  weights: w(200, 200, 200, 200, 200),
} as const;

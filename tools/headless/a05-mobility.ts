import { tick } from '@civilarium/contracts';
import { classOf, drawClass, proposalRow } from '@civilarium/sim-systems';
import type { MobilityClass } from '@civilarium/sim-systems';
import { randomFraction, seedKey, streams } from '@civilarium/sim-core';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(what);
}

const CLASSES: readonly MobilityClass[] = [0, 1, 2];

/**
 * A05: mask all destinations and evaluate 10,000 seeded proposals; all stay. Unmasked rows sum to one within 1e-9
 * (TDD section 11). Phase 3 decision 7: A05 tests M08's proposals alone, apart from M09's acceptance. Every class,
 * education level and mask with a class left open is checked, and 10,000 seeded draws with classes open never land
 * on a masked one.
 */
export function a05Mobility(): void {
  const key = seedKey('a05');
  for (let i = 0; i < 10_000; i += 1) {
    const from = CLASSES[i % 3] ?? 1;
    const education = Math.floor(randomFraction(key, streams.mobility, tick(i), 0, 0) * 4);
    check(proposalRow(from, education, [false, false, false]) === null, `proposal ${i} did not stay with every destination masked`);
  }
  const masks = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => CLASSES.map((c) => ((m >> c) & 1) === 1));
  for (const from of CLASSES) {
    for (let education = 0; education <= 3; education += 1) {
      for (const mask of masks.filter((m) => m.some(Boolean))) {
        const row = proposalRow(from, education, mask);
        check(row !== null, `class ${from}, education ${education}: an open row was empty`);
        const sum = (row ?? []).reduce((s, p) => s + p, 0);
        check(Math.abs(sum - 1) <= 1e-9, `class ${from}, education ${education}, mask ${mask.join('')}: row sums to ${sum}`);
        check((row ?? []).every((p, to) => mask[to] || p === 0), 'a masked class has a share');
      }
    }
  }
  for (let i = 0; i < 10_000; i += 1) {
    const mask = masks[1 + (i % 7)] ?? [true, true, true];
    const row = proposalRow(CLASSES[i % 3] ?? 1, i % 4, mask) ?? [];
    check(mask[drawClass(row, randomFraction(key, streams.mobility, tick(i), 1, 0))] === true, `draw ${i} landed on a masked class`);
  }
  check(classOf(0, 0) === 1, 'with no income anywhere, everyone is middle');
}

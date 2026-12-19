import { expect, test } from 'vitest';
import { canonicalText, sha256, stateHash } from '../hash.ts';
import { utf8 } from '../utf8.ts';

// Published SHA-256 examples (FIPS 180-4 / NIST).
test.each([
  ['', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'],
  ['abc', 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'],
  ['abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq', '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1'],
])('sha256 of %j matches the published digest', (text, digest) => {
  expect(sha256(utf8(text))).toBe(digest);
});

test('key order does not change the canonical form, array order does', () => {
  expect(canonicalText({ b: 1, a: [2, null, 'x'] })).toBe('{"a":[2,null,"x"],"b":1}');
  expect(stateHash({ b: 1, a: 2 })).toBe(stateHash({ a: 2, b: 1 }));
  expect(stateHash([1, 2])).not.toBe(stateHash([2, 1]));
});

test.each([[1.5], [NaN], [undefined], [new Map()], [() => 1], [10n]])('state holding %s cannot be hashed', (bad) => {
  expect(() => stateHash({ bad })).toThrow();
});

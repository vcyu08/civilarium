import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { expect, test } from 'vitest';

const root = fileURLToPath(new URL('../..', import.meta.url));
const eslint = new ESLint({ cwd: root });

async function errors(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: `${root}/${filePath}` });
  if (!result) throw new Error(`${filePath} was not linted`);
  return result.messages.map((m) => m.ruleId ?? m.message);
}

const load = (from: string) => `import { x } from '${from}';\nexport const y = x;\n`;

test.each([
  ['contracts', '@civilarium/content'],
  ['contracts', 'node:fs'],
  ['content', '@civilarium/sim-core'],
  ['sim-core', '@civilarium/client'],
  ['sim-core', '@civilarium/runtime'],
  ['sim-core', 'react'],
  ['sim-core', 'three'],
  ['sim-core', 'node:crypto'],
  ['sim-core', '../client/index.ts'],
  ['runtime', '@civilarium/client'],
  ['runtime', 'react'],
  ['client', '@civilarium/sim-core'],
  ['client', '@civilarium/content'],
  ['client', '@civilarium/runtime'],
  ['client', '../sim-core/index.ts'],
])('%s must not import %s', async (pkg, from) => {
  expect(await errors(`packages/${pkg}/probe.ts`, load(from))).toEqual(['no-restricted-imports']);
});

test.each([
  ['content', '@civilarium/contracts'],
  ['sim-core', '@civilarium/contracts'],
  ['sim-core', '@civilarium/content'],
  ['sim-core', './clock.ts'],
  ['runtime', '@civilarium/sim-core'],
  ['client', '@civilarium/runtime/messages'],
  ['client', 'react'],
  ['client', 'three'],
])('%s may import %s', async (pkg, from) => {
  expect(await errors(`packages/${pkg}/probe.ts`, load(from))).toEqual([]);
});

test('re-exports and dynamic imports cannot bypass the boundary', async () => {
  expect(await errors('packages/sim-core/probe.ts', `export * from 'react';\n`)).toEqual(['no-restricted-imports']);
  expect(await errors('packages/sim-core/probe.ts', `export const x = import('react');\n`)).toEqual(['no-restricted-syntax']);
});

test('the headless runner must not import the client', async () => {
  expect(await errors('tools/headless/probe.ts', load('@civilarium/client'))).toEqual(['no-restricted-imports']);
});

test.each([
  'Math.random()', 'Math.exp(1)', 'Math.log(1)', 'Math.pow(2, 3)', 'Math.sin(1)', `Math['random']()`,
  '2 ** 3', 'Date.now()', 'new Date()', 'performance.now()', `'a'.localeCompare('b')`,
])('sim-core must not use %s', async (expression) => {
  expect((await errors('packages/sim-core/probe.ts', `export const x: unknown = ${expression};\n`)).length).toBeGreaterThan(0);
});

test.each(['Math.floor(1.5)', 'Math.imul(3, 5)', 'Math.min(1, 2)'])('sim-core may use %s', async (expression) => {
  expect(await errors('packages/sim-core/probe.ts', `export const x = ${expression};\n`)).toEqual([]);
});

test.each(['contracts', 'content'])('%s follows the determinism rules, because sim-core runs its code', async (pkg) => {
  expect(await errors(`packages/${pkg}/probe.ts`, 'export const x = Math.random();\n')).toEqual(['no-restricted-syntax']);
});

test('any is banned', async () => {
  expect(await errors('packages/client/probe.ts', 'export let x: any;\n')).toContain('@typescript-eslint/no-explicit-any');
});

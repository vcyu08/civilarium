// @ts-check
import tseslint from 'typescript-eslint';

const packages = ['contracts', 'content', 'sim-core', 'sim-systems', 'lab', 'runtime', 'client'];

/**
 * Allow-list of imports for a folder, so a new dependency is illegal until someone permits it.
 * Relative paths may not climb into a sibling package.
 * @param {string[]} files
 * @param {string[]} allowed
 * @param {string[]} siblings
 * @returns {import('eslint').Linter.Config}
 */
function boundary(files, allowed, siblings = packages) {
  const names = allowed.map((name) => name.replaceAll('/', '\\/')).join('|');
  const bare = names === '' ? '^[^.]' : `^(?!(?:${names})$)[^.]`;
  return {
    files,
    rules: {
      'no-restricted-imports': ['error', {
        patterns: [{
          regex: `${bare}|\\.\\.\\/(?:.*\\/)?(?:${siblings.join('|')})(?:\\/|$)`,
          message: 'Breaks the module table in TDD section 01.',
        }],
      }],
    },
  };
}

const noDynamicImport = {
  selector: 'ImportExpression',
  message: 'Use static imports so the package boundary can be checked.',
};

// Only Math functions whose results ECMAScript specifies exactly.
const exactMath = '/^(abs|ceil|clz32|floor|fround|imul|max|min|round|sign|sqrt|trunc)$/';

export default tseslint.config(
  { ignores: ['**/node_modules/', '**/dist/'] },
  ...tseslint.configs.strict,
  boundary(['packages/contracts/**'], []),
  boundary(['packages/content/**'], ['@civilarium/contracts']),
  // Phase 8 decision 1: the rival tables are content too, kept out of the island's rules hash.
  // Phase 9 decision 1: so are the campaign's.
  boundary(['packages/sim-core/**'], ['@civilarium/contracts', '@civilarium/content', '@civilarium/content/rival', '@civilarium/content/campaign']),
  boundary(['packages/sim-systems/**'], ['@civilarium/contracts', '@civilarium/sim-core']),
  // Phase 7 decision 4: the lab runs the headless engine and nothing else.
  boundary(['packages/lab/**'], ['@civilarium/contracts', '@civilarium/sim-core', '@civilarium/sim-systems']),
  boundary(['packages/runtime/**'], ['@civilarium/contracts', '@civilarium/sim-core', '@civilarium/sim-systems', '@civilarium/lab']),
  boundary(
    ['packages/client/**'],
    ['@civilarium/contracts', '@civilarium/runtime/messages', 'react', 'react-dom/client', 'three'],
  ),
  boundary(
    ['tools/headless/**'],
    ['@civilarium/contracts', '@civilarium/content', '@civilarium/content/rival', '@civilarium/content/campaign', '@civilarium/sim-core', '@civilarium/sim-systems', '@civilarium/lab', '@civilarium/runtime', 'node:.*'],
    ['client'],
  ),
  // Tests may reach for the test runner and any package they exercise.
  { files: ['packages/*/test/**'], rules: { 'no-restricted-imports': 'off' } },
  {
    files: ['packages/{runtime,client}/**'],
    ignores: ['packages/*/test/**'],
    rules: { 'no-restricted-syntax': ['error', noDynamicImport] },
  },
  {
    // TDD section 03: the same seed and log must give bit-identical state on every engine.
    // Contracts and content are included because the simulation runs their code.
    // The lab too: a forecast must give the same answer from the same seed on every engine (Phase 7 decision 6).
    files: ['packages/{contracts,content,sim-core,sim-systems,lab}/**'],
    ignores: ['packages/*/test/**'],
    rules: {
      'no-restricted-syntax': ['error',
        noDynamicImport,
        { selector: `MemberExpression[object.name="Math"][computed=false][property.name!=${exactMath}]`, message: 'Host-dependent; use the pinned math.' },
        { selector: 'MemberExpression[object.name="Math"][computed=true]', message: 'Name the Math function directly so it can be checked.' },
        { selector: ':not(MemberExpression) > Identifier[name="Math"]', message: 'Do not alias Math.' },
        { selector: ':matches(BinaryExpression[operator="**"], AssignmentExpression[operator="**="])', message: 'Host-dependent; use the pinned pow.' },
        { selector: 'MemberExpression[property.name=/^(localeCompare|toLocale.*)$/]', message: 'Locale-dependent.' },
      ],
      'no-restricted-globals': ['error', 'Date', 'performance', 'crypto', 'Intl', 'globalThis'],
    },
  },
);

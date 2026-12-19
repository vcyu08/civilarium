import { test } from 'vitest';
import { fixtures } from '../headless/fixtures.ts';

for (const fixture of fixtures) test(`fixture ${fixture.id}`, { timeout: 60_000 }, fixture.run);

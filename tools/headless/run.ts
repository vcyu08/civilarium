import { fixtures } from './fixtures.ts';
import { runFixtures } from './runner.ts';

if (runFixtures(fixtures, (line) => { console.log(line); }) > 0) process.exitCode = 1;

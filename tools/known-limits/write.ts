import { writeFileSync } from 'node:fs';
import { KNOWN_LIMITS, limitsMarkdown } from '../../packages/client/known-limits.ts';

// Phase 9 Task 12: writes the known limits page in docs/ from the one the game shows (packages/client/known-limits.ts).
const page = new URL('../../docs/Civilarium_Known_Limits.md', import.meta.url);
writeFileSync(page, limitsMarkdown(KNOWN_LIMITS));
console.log(`wrote ${page.pathname}`);

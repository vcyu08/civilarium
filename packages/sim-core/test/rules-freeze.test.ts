import { expect, test } from 'vitest';
import { campaignRulesHash, rivalRulesHash, rulesHash, rulesVersion } from '../rules.ts';

/**
 * Phase 9 Task 10: the content is frozen for 1.0, with every DRAFT approved as it stood. Any later change to a number
 * changes one of these hashes, and saves made before it open read-only (Phase 6). If this fails, the change must be
 * a decision of the designer's, recorded in a plan, and then these values are updated with it.
 */
// Civilarium 1.3 (approved 2026-12-26): the crew stands down in a shortage, so the version is 1.3 and the hashes moved.
// 1.0's were phase-6.1, fe445000…, 4d211ef8… and 1de8c3aa….
test('the 1.3 rules are pinned: the island, the rival game and the campaign', () => {
  expect({ rulesVersion, rulesHash, rivalRulesHash, campaignRulesHash }).toEqual({
    rulesVersion: '1.3',
    rulesHash: '9972bc9de627f2eb3b5ce28fb26e7061b77d711deef0c3a40553d7e49ce5dfc1',
    rivalRulesHash: '1186bb20a3ccfb4394424757d9f9cbc9d95d45d9ab7c55e233b645711fd46a72',
    campaignRulesHash: '53c0f107a1e202939adcaf03dda75379cee70182a67a9bef0c63afb14eb1dd32',
  });
});

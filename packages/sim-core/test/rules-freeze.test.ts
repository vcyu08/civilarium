import { expect, test } from 'vitest';
import { campaignRulesHash, rivalRulesHash, rulesHash, rulesVersion } from '../rules.ts';

/**
 * Phase 9 Task 10: the content is frozen for 1.0, with every DRAFT approved as it stood. Any later change to a number
 * changes one of these hashes, and saves made before it open read-only (Phase 6). If this fails, the change must be
 * a decision of the designer's, recorded in a plan, and then these values are updated with it.
 */
test('the 1.0 rules are pinned: the island, the rival game and the campaign', () => {
  expect({ rulesVersion, rulesHash, rivalRulesHash, campaignRulesHash }).toEqual({
    rulesVersion: 'phase-6.1',
    rulesHash: 'fe445000323aaa1c60b5633f92a6274786c60cd60bcffe64e821c3b8479c720c',
    rivalRulesHash: '4d211ef8299716a012bfc1f40815610f9ba1ca893814ebf8fc20685962055a02',
    campaignRulesHash: '1de8c3aa26ff8e245dca5c3ca72a152a0c766fa52178ef4a04a32c2c57be0875',
  });
});

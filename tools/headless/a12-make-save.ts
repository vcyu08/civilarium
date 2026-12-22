import { writeFileSync } from 'node:fs';
import { firstTickOfDay, gameDay } from '@civilarium/contracts';
import type { TileId, World } from '@civilarium/contracts';
import { MemoryShelf, Session, SimLink } from '@civilarium/runtime';
import { tileIdAt } from '@civilarium/sim-core';

// Phase 9 Task 8 (decision 8): makes the real save A12 restores. It is run, unchanged, at the last commit of each
// earlier phase, in a worktree of that commit, through the game's own session, and its file is checked in:
//   git worktree add /tmp/p6 85e900e && cp tools/headless/a12-make-save.ts /tmp/p6/tools/headless/ && cd /tmp/p6
//   pnpm install --offline && node tools/headless/a12-make-save.ts <out.json> [island|rival]
// The game: a path and a dock on Aurel, played at 20x to day 200, bookmarked and exported.

const [out, kind = 'island'] = process.argv.slice(2);
if (out === undefined || (kind !== 'island' && kind !== 'rival')) throw new Error('usage: a12-make-save.ts <out.json> [island|rival]');

function at(q: number, r: number): TileId {
  const tile = tileIdAt(q, r);
  if (tile === null) throw new Error(`no cell at ${q},${r}`);
  return tile;
}

let now = 0;
const session = new Session((response) => { link.receive(structuredClone(response)); }, new MemoryShelf());
const link = new SimLink((request) => { session.receive(structuredClone(request), now); }, 'a12');
const world = (): World => {
  if (link.fault !== null || !link.world) throw new Error(link.fault ?? 'no world');
  return link.world;
};
// Phases 6 and 7 have no rival opening; their link takes only 'greybox', so the type is loosened for them.
if (kind === 'rival') link.init('aurel', 'rival' as never); else link.init('aurel');
for (const r of [1, 2, 3, 4]) link.queue({ type: 'PlacePath', edge: [at(0, r), at(0, r + 1)], edgeRevision: 0 });
link.queue({ type: 'PlaceBuilding', recipe: 'dock', tileId: at(0, 5), tileRevision: 0 });
link.setSpeed(20);
const end = firstTickOfDay(gameDay(201));
let stalled = 0;
while (world().tick < end) {
  const before = world().tick;
  now += 1;
  session.pump(now);
  // The game pauses itself at a shortage or a review (GDD section 02); play resumes, as a player would.
  stalled = world().tick === before ? stalled + 1 : 0;
  if (stalled > 1000) { link.setSpeed(20); stalled = 0; }
}
link.pause();
link.bookmark('A12');
await session.settled();
link.exportSave();
await session.settled();
const file = link.exported;
if (!file) throw new Error('nothing was exported');
writeFileSync(out, file.text);
console.log(`${out}: tick ${world().tick}, ${file.fileName}, ${file.text.length} bytes`);
